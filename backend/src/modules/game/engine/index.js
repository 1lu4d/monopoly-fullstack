// PURE game engine: no express, socket.io, redis or I/O. State in -> new state out.
// RNG is injected, so the engine is deterministic and trivially testable.
import { ACTIONS } from '@monopoly/shared'
import { BOARD, BOARD_SIZE, isPurchasableAsset } from './board.js'

export class GameRuleError extends Error {
  constructor(code) {
    super(code)
    this.code = code
  }
}

export function createGame(players) {
  return {
    phase: 'ROLL', // ROLL -> ACTION -> (END_TURN) -> ROLL
    turn: 0,
    order: players.map((p) => p.id),
    players: Object.fromEntries(
      players.map((p) => [p.id, { ...p, pos: 0, cash: 1500, props: [] }])
    ),
    dice: null,
    secret: { chanceDeck: [] } // server-only; never exposed (see game.serializer.js)
  }
}

const roll = (rng) => 1 + Math.floor(rng() * 6)

function requireActionPhase(state) {
  if (state.phase !== 'ACTION') throw new GameRuleError('WRONG_PHASE')
}

const handlers = {
  [ACTIONS.ROLL_DICE](state, _action, rng) {
    if (state.phase !== 'ROLL') throw new GameRuleError('WRONG_PHASE')
    const dice = [roll(rng), roll(rng)]
    const player = state.players[state.order[state.turn]]
    const target = player.pos + dice[0] + dice[1]
    if (target >= BOARD_SIZE) player.cash += 200 // passed GO
    player.pos = target % BOARD_SIZE
    state.dice = dice
    console.log(state)
    state.phase = 'ACTION' // TODO: resolve rent, cards, and jail effects.
    return state
  },
  [ACTIONS.BUY_ASSET](state, action) {
    requireActionPhase(state)
    const player = state.players[state.order[state.turn]]
    const tileId = action.payload?.tileId
    const tile = Number.isInteger(tileId) ? BOARD[tileId] : null
    if (!tile || !isPurchasableAsset(tile))
      throw new GameRuleError('NOT_PURCHASABLE_ASSET')
    if (player.pos !== tileId) throw new GameRuleError('NOT_LANDED_ON_ASSET')
    if (
      Object.values(state.players).some((owner) => owner.props.includes(tileId))
    ) {
      throw new GameRuleError('ASSET_OWNED')
    }
    if (player.cash < tile.price) throw new GameRuleError('INSUFFICIENT_CASH')
    player.cash -= tile.price
    player.props.push(tileId)
    return state
  },
  [ACTIONS.SELL_ASSET](state, action) {
    requireActionPhase(state)
    const player = state.players[state.order[state.turn]]
    const tileId = action.payload?.tileId
    const tile = Number.isInteger(tileId) ? BOARD[tileId] : null
    if (!tile || !isPurchasableAsset(tile))
      throw new GameRuleError('NOT_PURCHASABLE_ASSET')
    const assetIndex = player.props.indexOf(tileId)
    if (assetIndex === -1) throw new GameRuleError('NOT_OWNER')
    player.props.splice(assetIndex, 1)
    player.cash += Math.floor(Math.trunc(tile.price / 2))
    return state
  },
  [ACTIONS.END_TURN](state) {
    if (state.phase !== 'ACTION') throw new GameRuleError('WRONG_PHASE')
    state.turn = (state.turn + 1) % state.order.length
    state.phase = 'ROLL'
    return state
  }
}

export function applyAction(state, playerId, action, rng = Math.random) {
  if (state.order[state.turn] !== playerId)
    throw new GameRuleError('NOT_YOUR_TURN')
  const handler = handlers[action.type]
  if (!handler) throw new GameRuleError('UNKNOWN_ACTION')
  return handler(structuredClone(state), action, rng)
}
