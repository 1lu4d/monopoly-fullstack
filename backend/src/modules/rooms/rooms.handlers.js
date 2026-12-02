import { C2S, DISCONNECT_GRACE_MS, MAX_SPECTATORS, S2C } from '@monopoly/shared';
import { AppError } from '../../common/errors.js';
import { handle } from '../../sockets/handle.js';
import { announce } from '../chat/chat.handlers.js';
import * as chat from '../chat/chat.service.js';
import { broadcast } from '../game/game.broadcast.js';
import * as gameService from '../game/game.service.js';
import * as lifecycle from '../lifecycle/lifecycle.service.js';
import { createPresence } from './presence.js';
import * as service from './rooms.service.js';

let presence = createPresence({});
let reconcileTimer = null;
const log = (what) => (error) => { if (error?.status !== 404) console.error(what, error); }; // 404: the room is gone already

// What clients get as the room: the room + who is watching + who is disconnected (with the
// deadline of their countdown) + the server clock (to show the countdown correctly).
async function snapshot(io, roomId, room) {
  const { banned: _banned, ...visible } = room;
  const sockets = await io.in(roomId).fetchSockets();
  const watching = new Set(sockets.map((s) => s.data.user.sub).filter((id) => !service.isSeated(room, id)));
  return { ...visible, spectators: watching.size, offline: presence.offline(roomId), serverTime: Date.now() };
}

export async function emitRoom(io, roomId, room) {
  const current = room ?? await service.getRoom(roomId);
  io.to(roomId).emit(S2C.ROOM_STATE, await snapshot(io, roomId, current));
}

async function assertSpectatorSpace(io, roomId, room, user) {
  const sockets = await io.in(roomId).fetchSockets();
  const watching = new Set(sockets.map((s) => s.data.user.sub).filter((id) => !service.isSeated(room, id)));
  if (!watching.has(user.sub) && watching.size >= MAX_SPECTATORS) throw new AppError(409, 'SPECTATORS_FULL');
}

// Connection tracking: a seated player who loses the connection has DISCONNECT_GRACE_MS to come
// back (the countdown is shown to everyone). Then: in the lobby they are removed from the room;
// in a running game they are taken out of the game (money and properties go to the bank) and
// can only watch from then on.
// Safety net: the connections counted as "in the room" are compared with the sockets that really
// exist. A connection that vanished without us noticing (a missed disconnect event, a socket that
// died while its join was still running) starts the countdown like any other lost connection.
function reconcile(io) {
  for (const { roomId, userId, socketId } of presence.tracked()) {
    const live = io.sockets.sockets.get(socketId);
    if (!live || live.data.roomId !== roomId) presence.disconnect(roomId, userId, socketId);
  }
}

export const trackedConnections = () => presence.tracked(); // for tests

export function initRoomPresence(io, { graceMs = DISCONNECT_GRACE_MS, reconcileMs = 3000 } = {}) {
  clearInterval(reconcileTimer);
  reconcileTimer = setInterval(() => reconcile(io), reconcileMs);
  reconcileTimer.unref?.();
  presence = createPresence({
    graceMs,
    onDisconnect: (roomId) => { emitRoom(io, roomId).catch(log('presence (disconnect) failed')); },
    onReconnect: (roomId) => { emitRoom(io, roomId).catch(log('presence (reconnect) failed')); },
    async onOffline(roomId, userId) {
      try {
        const room = await service.getRoom(roomId);
        const player = room.players.find((p) => p.id === userId);
        if (!player) return;
        if (room.status === 'lobby') {
          const result = await service.removePlayer(roomId, userId);
          await emitRoom(io, roomId, result.room);
        } else {
          const result = await lifecycle.removeFromRunningGame(roomId, userId);
          if (!result) return;
          await emitRoom(io, roomId, result.room);
          if (result.game) await broadcast(io, roomId, result.game.state, result.game.events);
        }
        await announce(io, roomId, 'player_left', { name: player.name });
      } catch (error) {
        log('presence (offline) failed')(error);
      }
    },
  });
}

const roomOf = (socket) => {
  if (!socket.data.roomId) throw new AppError(400, 'NOT_IN_ROOM');
  return socket.data.roomId;
};

export function registerRoomHandlers(io, socket) {
  socket.on(C2S.ROOM_JOIN, handle(async ({ roomId }) => {
    const user = socket.data.user;
    const { room, seated, added } = await service.enterRoom(roomId, user);
    if (!seated) await assertSpectatorSpace(io, roomId, room, user);
    socket.data.roomId = roomId;
    await socket.join(roomId);
    if (seated) {
      presence.connect(roomId, user.sub, socket.id);
      // the connection may have died while we were busy (its 'disconnect' event came too early to
      // know the room): count it as lost now, otherwise the seat would never expire
      if (socket.disconnected) presence.disconnect(roomId, user.sub, socket.id);
    }
    await emitRoom(io, roomId, room);
    socket.emit(S2C.CHAT_HISTORY, await chat.history(roomId));
    if (added) await announce(io, roomId, 'player_joined', { name: user.name });
    const game = await gameService.getPublicState(roomId, user.sub);
    if (game) socket.emit(S2C.GAME_STATE, game);
    return snapshot(io, roomId, room);
  }));

  // A spectator sits down at a free seat (in a running game: as a new player).
  socket.on(C2S.ROOM_TAKE_SEAT, handle(async () => {
    const roomId = roomOf(socket);
    const user = socket.data.user;
    const { room, game, added } = await lifecycle.takeSeat(roomId, user);
    for (const other of await io.in(roomId).fetchSockets()) { // every open tab of this user sits now
      if (other.data.user.sub === user.sub) presence.connect(roomId, user.sub, other.id);
    }
    if (socket.disconnected) presence.disconnect(roomId, user.sub, socket.id);
    await emitRoom(io, roomId, room);
    if (added) await announce(io, roomId, 'player_joined', { name: user.name });
    if (game) await broadcast(io, roomId, game.state, game.events);
    return snapshot(io, roomId, room);
  }));

  // The host changes one or several settings (see shared/src/rules.js); everyone sees the result.
  socket.on(C2S.ROOM_SETTINGS, handle(async (patch) => {
    const roomId = roomOf(socket);
    await emitRoom(io, roomId, await service.updateSettings(roomId, socket.data.user.sub, patch));
  }));

  socket.on(C2S.ROOM_KICK, handle(async ({ userId }) => {
    const roomId = roomOf(socket);
    const { room, removed } = await service.kickPlayer(roomId, socket.data.user.sub, userId);
    presence.forget(roomId, userId);
    for (const target of await io.in(roomId).fetchSockets()) {
      if (target.data.user.sub !== userId) continue;
      target.emit(S2C.ROOM_KICKED);
      target.leave(roomId);
      target.data.roomId = null;
    }
    await emitRoom(io, roomId, room);
    await announce(io, roomId, 'player_kicked', { name: removed.name });
  }));

  // "Leave room": in the lobby the player is removed at once; in a running game they just go away
  // (the countdown starts); a spectator simply leaves.
  socket.on(C2S.ROOM_LEAVE, handle(async () => {
    const roomId = socket.data.roomId;
    if (!roomId) return;
    const userId = socket.data.user.sub;
    const { room, removed } = await service.leaveRoom(roomId, userId);
    socket.data.roomId = null;
    await socket.leave(roomId);
    if (removed) {
      presence.forget(roomId, userId);
      await announce(io, roomId, 'player_left', { name: removed.name });
    } else {
      presence.disconnect(roomId, userId, socket.id);
    }
    await emitRoom(io, roomId, removed ? room : undefined);
  }));

  socket.on('disconnect', async () => {
    const roomId = socket.data.roomId;
    if (!roomId) return;
    const userId = socket.data.user.sub;
    presence.disconnect(roomId, userId, socket.id); // a seated player: the countdown starts
    try {
      const room = await service.getRoom(roomId);
      if (!service.isSeated(room, userId)) await emitRoom(io, roomId, room); // one spectator less
    } catch (error) {
      log('disconnect failed')(error);
    }
  });
}
