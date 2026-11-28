import { C2S, S2C } from '@monopoly/shared';
import { AppError } from '../../common/errors.js';
import { handle } from '../../sockets/handle.js';
import { announce } from '../chat/chat.handlers.js';
import * as chat from '../chat/chat.service.js';
import * as gameService from '../game/game.service.js';
import { createPresence } from './presence.js';
import * as service from './rooms.service.js';

let presence = createPresence({});

// Connection tracking: a lost connection is announced only after a grace period (see presence.js).
// Lobby: the player is removed (and the host role moves on). Game: they stay, the chat just says so.
export function initRoomPresence(io, { graceMs = 15_000 } = {}) {
  presence = createPresence({
    graceMs,
    async onOffline(roomId, userId) {
      try {
        const room = await service.getRoom(roomId);
        const player = room.players.find((p) => p.id === userId);
        if (!player) return;
        if (room.status === 'lobby') {
          const result = await service.removePlayer(roomId, userId);
          io.to(roomId).emit(S2C.ROOM_STATE, result.room);
          await announce(io, roomId, 'player_left', { name: player.name });
        } else {
          await announce(io, roomId, 'player_disconnected', { name: player.name });
        }
      } catch (error) {
        if (error?.status !== 404) console.error('presence (offline) failed', error); // 404: the room is gone already
      }
    },
    async onOnline(roomId, userId) {
      try {
        const room = await service.getRoom(roomId);
        const player = room.players.find((p) => p.id === userId);
        if (player && room.status !== 'lobby') await announce(io, roomId, 'player_reconnected', { name: player.name });
      } catch (error) {
        if (error?.status !== 404) console.error('presence (online) failed', error);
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
    const { room, added } = await service.enterRoom(roomId, socket.data.user);
    socket.data.roomId = roomId;
    await socket.join(roomId);
    presence.connect(roomId, socket.data.user.sub, socket.id);
    io.to(roomId).emit(S2C.ROOM_STATE, room);
    socket.emit(S2C.CHAT_HISTORY, await chat.history(roomId));
    if (added) await announce(io, roomId, 'player_joined', { name: socket.data.user.name });
    const game = await gameService.getPublicState(roomId, socket.data.user.sub);
    if (game) socket.emit(S2C.GAME_STATE, game);
    return room;
  }));

  // The host changes one or several settings (see shared/src/rules.js); everyone sees the result.
  socket.on(C2S.ROOM_SETTINGS, handle(async (patch) => {
    const roomId = roomOf(socket);
    const room = await service.updateSettings(roomId, socket.data.user.sub, patch);
    io.to(roomId).emit(S2C.ROOM_STATE, room);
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
    io.to(roomId).emit(S2C.ROOM_STATE, room);
    await announce(io, roomId, 'player_kicked', { name: removed.name });
  }));

  // "Leave room": in the lobby the player is removed at once, in a running game they just go away.
  socket.on(C2S.ROOM_LEAVE, handle(async () => {
    const roomId = socket.data.roomId;
    if (!roomId) return;
    const userId = socket.data.user.sub;
    const { room, removed } = await service.leaveRoom(roomId, userId);
    socket.data.roomId = null;
    await socket.leave(roomId);
    if (removed) {
      presence.forget(roomId, userId);
      io.to(roomId).emit(S2C.ROOM_STATE, room);
      await announce(io, roomId, 'player_left', { name: removed.name });
    } else {
      presence.disconnect(roomId, userId, socket.id);
    }
  }));

  socket.on('disconnect', () => {
    if (socket.data.roomId) presence.disconnect(socket.data.roomId, socket.data.user.sub, socket.id);
  });
}
