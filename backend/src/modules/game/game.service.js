import { ACTIONS } from '@monopoly/shared';
import { AppError } from '../../common/errors.js';
import * as rooms from '../rooms/rooms.service.js';
import * as repo from './game.repository.js';
import { createGame, applyAction, GameRuleError } from './engine/index.js';
import { toPublicState } from './game.serializer.js';

export async function getPublicState(roomId, viewerId) {
  const state = await repo.load(roomId);
  return state ? toPublicState(state, viewerId) : null;
}

export async function dispatch(roomId, userId, action) {
  // TODO: serialize actions per room (Redis lock / queue) to avoid load-modify-save races.
  // TODO: on game over, write the result to Postgres (games / game_players).
  try {
    if (action.type === ACTIONS.START) return await start(roomId, userId);
    const state = await repo.load(roomId);
    if (!state) throw new AppError(404, 'GAME_NOT_FOUND');
    const result = applyAction(state, userId, action); // { state, events }
    await repo.save(roomId, result.state);
    return result;
  } catch (e) {
    throw e instanceof GameRuleError ? new AppError(422, e.code) : e;
  }
}

async function start(roomId, userId) {
  const room = await rooms.getRoom(roomId);
  if (room.hostId !== userId) throw new AppError(403, 'HOST_ONLY');
  if (room.players.length < 2) throw new AppError(409, 'NOT_ENOUGH_PLAYERS');
  const state = createGame(room.players);
  await rooms.markStarted(roomId);
  await repo.save(roomId, state);
  return { state, events: [] };
}
