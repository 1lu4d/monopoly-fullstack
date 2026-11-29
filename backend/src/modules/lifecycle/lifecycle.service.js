// Things that change the ROOM and the GAME together (seats, leaving, starting). They hold the
// room lock for all the steps; the game lock is taken inside (always in this order: room, then
// game), so two of them can never wait for each other.
import * as game from '../game/game.service.js';
import * as rooms from '../rooms/rooms.service.js';

// START: the room must not change (nobody sits down / leaves) while the game is being created.
export const startGame = (roomId, task) => rooms.withLock(roomId, task);

// A spectator asks for a free seat: in the lobby they just sit down, in a running game they also
// become a player (starting cash, no properties, last in the turn order).
// -> { room, game: { state, events } | null }
export function takeSeat(roomId, user) {
  return rooms.withLock(roomId, async () => {
    const room = await rooms.getRoom(roomId);
    if (rooms.isSeated(room, user.sub)) return { room, game: null, added: false };
    rooms.assertCanSeat(room, user.sub);
    if (room.status === 'playing') {
      const result = await game.addPlayer(roomId, rooms.makeSeat(room, user));
      return { room: await rooms.seatNow(roomId, user), game: result, added: true };
    }
    return { room: await rooms.seatNow(roomId, user), game: null, added: true };
  });
}

// A seated player of a RUNNING game stayed disconnected too long.
// -> { room, game } or null when they were not in a running game.
export function removeFromRunningGame(roomId, userId) {
  return rooms.withLock(roomId, async () => {
    const room = await rooms.getRoom(roomId);
    if (room.status !== 'playing' || !rooms.isSeated(room, userId)) return null;
    const result = await game.removePlayer(roomId, userId);
    return { room: await rooms.eliminateNow(roomId, userId), game: result };
  });
}

// A player went bankrupt: the game already knows, the room has to free the seat.
export const eliminate = (roomId, userId) => rooms.withLock(roomId, () => rooms.eliminateNow(roomId, userId));
