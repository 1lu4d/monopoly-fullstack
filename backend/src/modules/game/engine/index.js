// PURE game engine: no express, socket.io, redis or I/O.
// applyAction(state, playerId, action, rng) -> { state, events }
// RNG is injected, so the engine is deterministic and trivially testable.
import { GameRuleError } from './errors.js'
import { actions } from './actions.js'
import { START_CASH } from './rules.js'
import { currentPlayerId } from './selectors.js'
import { createDecks } from './cards/deck.js'
import { createRules } from './settings.js'

export { GameRuleError }

// rules: the host's room settings (see shared/src/rules.js); missing keys use the defaults
export function createGame(players, rng = Math.random, rules = {}) {
  return {
    phase: 'ROLL', // ROLL -> ACTION -> ROLL ... | DEBT | GAME_OVER
    turn: 0,
    order: players.map((p) => p.id),
    players: Object.fromEntries(
      players.map((p) => [
        p.id,
        { ...p, pos: 0, cash: START_CASH, jail: null, jailCards: 0, bankrupt: false }
      ])
    ),
    owners: {}, // tileId -> playerId
    buildings: {}, // tileId -> level (1-4 houses, 5 hotel)
    rules: createRules(rules),
    dice: null,
    doubles: 0, // doubles rolled in the current turn
    extraRoll: false, // current player must roll again after END_TURN
    hasBought: false, // an asset was already bought after the current roll
    debt: null, // { playerId, amount, creditorId }
    winnerId: null,
    secret: { decks: createDecks(rng) } // server-only (card order); never exposed (see game.serializer.js)
  }
}

export function applyAction(state, playerId, action, rng = Math.random) {
  if (state.phase === 'GAME_OVER') throw new GameRuleError('GAME_OVER')
  const def = actions[action.type]
  if (!def) throw new GameRuleError('UNKNOWN_ACTION')
  if (def.who === 'current' && currentPlayerId(state) !== playerId) {
    throw new GameRuleError('NOT_YOUR_TURN')
  }
  const next = structuredClone(state)
  const ctx = { rng, playerId, events: [] }
  def.run(next, action, ctx)
  return { state: next, events: ctx.events }
}
