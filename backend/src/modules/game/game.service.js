import { ACTIONS } from '@monopoly/shared';
import { AppError } from '../../common/errors.js';
import * as rooms from '../rooms/rooms.service.js';
import * as repo from './game.repository.js';
import { createKeyedLock } from '../../common/lock.js';
import { createGame, applyAction, settleAuction, isAuctionDue, addPlayerToGame, removePlayerFromGame, GameRuleError } from './engine/index.js';
import { toPublicState } from './game.serializer.js';

// ---------- one action at a time per room ----------
// Realtime auctions mean several players act at once; without this, two bids could both be
// computed from the same saved state and one would be lost (load-modify-save race).
const locks = createKeyedLock();
const withRoomLock = (roomId, task) => locks.run(roomId, task);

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
  await rooms.markStartedNow(roomId); // the caller (lifecycle.startGame) holds the room lock
  await repo.save(roomId, state);
  return { state, events: [] };
}

// A player stayed disconnected too long: take them out of the running game (see engine/leave.js).
// -> { state, events } or null
export function removePlayer(roomId, userId) {
  return withRoomLock(roomId, async () => {
    let state = await repo.load(roomId);
    if (!state) return null;
    state = await settleIfDue(roomId, state);
    const result = removePlayerFromGame(state, userId);
    if (!result) return null;
    await repo.save(roomId, result.state);
    syncAuctionTimer(roomId, result.state);
    return result;
  });
}

// Someone takes a free seat in a running game.
export function addPlayer(roomId, player) {
  return withRoomLock(roomId, async () => {
    try {
      const state = await repo.load(roomId);
      if (!state) throw new AppError(404, 'GAME_NOT_FOUND');
      const result = addPlayerToGame(state, player);
      await repo.save(roomId, result.state);
      return result;
    } catch (e) {
      throw e instanceof GameRuleError ? new AppError(422, e.code) : e;
    }
  });
}
