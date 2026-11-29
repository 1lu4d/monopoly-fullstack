import { S2C } from '@monopoly/shared';
import { toPublicState } from './game.serializer.js';

// Each viewer gets their own projection of the state; events are public.
export async function broadcast(io, roomId, state, events = []) {
  for (const s of await io.in(roomId).fetchSockets()) {
    s.emit(S2C.GAME_STATE, toPublicState(state, s.data.user.sub));
  }
  // Public events (RENT_CHARGED, MOVED, ...) for animations and the game log.
  if (events.length) io.to(roomId).emit(S2C.GAME_EVENTS, events);
}
