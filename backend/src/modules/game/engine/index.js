// PURE game engine: no express, socket.io, redis or I/O.
// applyAction(state, playerId, action, rng, now) -> { state, events }
// RNG is injected, so the engine is deterministic and trivially testable.
import { GameRuleError } from './errors.js'
import { actions } from './actions.js'
import { currentPlayerId } from './selectors.js'
import { createDecks } from './cards/deck.js'
import { createRules } from './settings.js'
import { finishAuction, isAuctionDue } from './auction.js'
import { pruneTrades } from './trades.js'

export { GameRuleError, isAuctionDue }
export { addPlayerToGame, removePlayerFromGame } from './leave.js'

// rules: the host's room settings (see shared/src/rules.js); missing keys use the defaults
export function createGame(players, rng = Math.random, rules = {}) {
  const settings = createRules(rules)
  return {
    phase: 'ROLL', // ROLL -> ACTION -> ROLL ... | AUCTION | DEBT | GAME_OVER
    turn: 0,
    order: players.map((p) => p.id),
    players: Object.fromEntries(
      players.map((p) => [
        p.id,
        { ...p, pos: 0, cash: settings.startingCash, jail: null, jailCards: 0, bankrupt: false }
      ])
    ),
    owners: {}, // tileId -> playerId
    buildings: {}, // tileId -> level (1-4 houses, 5 hotel)
    rules: settings,
    dice: null,
    doubles: 0, // doubles rolled in the current turn
    extraRoll: false, // current player must roll again after END_TURN
    hasBought: false, // an asset was already bought after the current roll
    auctioned: false, // the property under the player was already put up for auction
    auction: null, // running auction (see auction.js)
    trades: [], // open trade proposals (see trades.js)
    nextTradeId: 1,
    debt: null, // { playerId, amount, creditorId }
    winnerId: null,
    secret: { decks: createDecks(rng) } // server-only (card order); never exposed (see game.serializer.js)
  }
}

// now: injected clock (ms) for timed rules (realtime auctions), like rng it keeps the engine testable
export function applyAction(state, playerId, action, rng = Math.random, now = Date.now()) {
  if (state.phase === 'GAME_OVER') throw new GameRuleError('GAME_OVER')
  const def = actions[action.type]
  if (!def) throw new GameRuleError('UNKNOWN_ACTION')
  if (def.who === 'current' && currentPlayerId(state) !== playerId) {
    throw new GameRuleError('NOT_YOUR_TURN')
  }
  if (def.who === 'any' && !state.players[playerId]) throw new GameRuleError('NOT_IN_GAME')
  const next = structuredClone(state)
  const ctx = { rng, playerId, now, events: [] }
  def.run(next, action, ctx)
  pruneTrades(next, ctx) // drop trades this action made impossible (bankruptcy, sold property)
  return { state: next, events: ctx.events }
}

// Finishes a realtime auction whose countdown ran out. Not an action: nobody "does" it, the
// server calls it from a timer (or lazily). Returns null when there is nothing to settle.
export function settleAuction(state, now = Date.now()) {
  if (!isAuctionDue(state, now)) return null
  const next = structuredClone(state)
  const ctx = { now, events: [] }
  finishAuction(next, ctx)
  return { state: next, events: ctx.events }
}
