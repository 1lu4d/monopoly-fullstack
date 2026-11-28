import { ACTIONS } from '@monopoly/shared';
import { AppError } from '../../common/errors.js';
import * as rooms from '../rooms/rooms.service.js';
import * as repo from './game.repository.js';
import { createGame, applyAction, settleAuction, isAuctionDue, GameRuleError } from './engine/index.js';
import { toPublicState } from './game.serializer.js';

// ---------- one action at a time per room ----------
// Realtime auctions mean several players act at once; without this, two bids could both be
// computed from the same saved state and one would be lost (load-modify-save race).
// In-process lock: right for ONE server instance. For several instances use a Redis lock.
const locks = new Map();

function withRoomLock(roomId, task) {
  const previous = locks.get(roomId) ?? Promise.resolve();
  const run = previous.then(task);
  const tail = run.catch(() => {});
  locks.set(roomId, tail);
  tail.then(() => { if (locks.get(roomId) === tail) locks.delete(roomId); });
  return run;
}

// ---------- pushing changes the server makes by itself (auction timer) ----------
let notifier = () => {};
export const setNotifier = (fn) => { notifier = fn; };

// ---------- realtime auction clock ----------
const timers = new Map();

function syncAuctionTimer(roomId, state) {
  clearTimeout(timers.get(roomId));
  timers.delete(roomId);
  if (state.phase !== 'AUCTION' || state.auction?.mode !== 'realtime') return;
  const delay = Math.max(0, state.auction.endsAt - Date.now()) + 25;
  const timer = setTimeout(() => {
    timers.delete(roomId);
    withRoomLock(roomId, async () => {
      const current = await repo.load(roomId);
      if (current) await settleIfDue(roomId, current);
    }).catch((error) => console.error('auction timer failed', error));
  }, delay);
  timer.unref?.();
  timers.set(roomId, timer);
}

// Finishes the auction if its countdown ran out. Call it inside the room lock.
async function settleIfDue(roomId, state) {
  const settled = settleAuction(state);
  if (!settled) return state;
  await repo.save(roomId, settled.state);
  syncAuctionTimer(roomId, settled.state);
  notifier(roomId, settled.state, settled.events);
  return settled.state;
}

export async function getPublicState(roomId, viewerId) {
  let state = await repo.load(roomId);
  // The server may have restarted during an auction (timers are lost): settle it lazily.
  if (state && isAuctionDue(state, Date.now())) {
    state = await withRoomLock(roomId, async () => settleIfDue(roomId, await repo.load(roomId)));
  } else if (state) {
    syncAuctionTimer(roomId, state);
  }
  return state ? toPublicState(state, viewerId) : null;
}

export function dispatch(roomId, userId, action) {
  // TODO: on game over, write the result to Postgres (games / game_players).
  return withRoomLock(roomId, async () => {
    try {
      if (action.type === ACTIONS.START) return await start(roomId, userId);
      let state = await repo.load(roomId);
      if (!state) throw new AppError(404, 'GAME_NOT_FOUND');
      // an auction that already timed out must be settled before the next action is applied
      state = await settleIfDue(roomId, state);
      const result = applyAction(state, userId, action); // { state, events }
      await repo.save(roomId, result.state);
      syncAuctionTimer(roomId, result.state);
      return result;
    } catch (e) {
      throw e instanceof GameRuleError ? new AppError(422, e.code) : e;
    }
  });
}

async function start(roomId, userId) {
  const room = await rooms.getRoom(roomId);
  if (room.hostId !== userId) throw new AppError(403, 'HOST_ONLY');
  if (room.players.length < 2) throw new AppError(409, 'NOT_ENOUGH_PLAYERS');
  const { maxPlayers: _maxPlayers, ...rules } = room.settings; // the host's settings: rules + lobby-only options
  const state = createGame(room.players, Math.random, rules);
  await rooms.markStarted(roomId);
  await repo.save(roomId, state);
  return { state, events: [] };
}
