// Players leaving and entering a running game (pure functions, like settleAuction).
import { removeBidder } from './auction.js'
import { DECK_OF_CARD, returnToBottom } from './cards/deck.js'
import { GameRuleError } from './errors.js'
import { advanceTurn, checkGameOver } from './rules.js'
import { currentPlayerId, tilesOwnedBy } from './selectors.js'
import { rulesOf } from './settings.js'
import { pruneTrades } from './trades.js'

// A player who stayed disconnected too long is taken out of the game:
//  - a debt is paid from their CASH only (nothing is sold), the rest of the money goes to the bank;
//  - their properties go back to the bank, free and without houses; jail cards return to the decks;
//  - an auction they started or lead is cancelled; their trades are cancelled;
//  - if it was their turn it passes on; if one player is left, the game is over.
// -> { state, events } or null when there is nothing to do.
export function removePlayerFromGame(state, playerId, now = Date.now(), rng = Math.random) {
  const player = state.players[playerId]
  if (!player || player.bankrupt || state.phase === 'GAME_OVER') return null
  const next = structuredClone(state)
  const ctx = { events: [], now, rng }
  const leaving = next.players[playerId]
  const wasCurrent = currentPlayerId(next) === playerId

  if (next.debt?.playerId === playerId) {
    let available = leaving.cash
    const payouts = next.debt.payouts ?? (next.debt.creditorId ? [{ to: next.debt.creditorId, amount: next.debt.amount }] : [])
    for (const { to, amount } of payouts) {
      const paid = Math.min(available, amount)
      next.players[to].cash += paid
      available -= paid
    }
    next.debt = null
  }
  leaving.cash = 0
  for (const tileId of tilesOwnedBy(next, playerId)) {
    delete next.owners[tileId]
    if (next.buildings) delete next.buildings[tileId]
  }
  for (const id of leaving.jailCardIds ?? []) returnToBottom(next, DECK_OF_CARD[id], id, rng)
  leaving.jailCards = 0
  leaving.jailCardIds = []
  leaving.jail = null
  leaving.bankrupt = true
  leaving.left = true
  ctx.events.push({ type: 'PLAYER_LEFT', playerId })

  removeBidder(next, ctx, playerId)
  pruneTrades(next, ctx)
  if (checkGameOver(next, ctx)) return { state: next, events: ctx.events }
  if (wasCurrent) {
    advanceTurn(next)
    ctx.events.push({ type: 'TURN_ENDED', playerId, nextPlayerId: currentPlayerId(next) })
  }
  return { state: next, events: ctx.events }
}

// Someone takes a free seat in a running game: starting cash from the room rules, no
// properties, last in the turn order, on the Start tile. A player who was already in this game
// (also one who left or went bankrupt) can never come back as a player.
export function addPlayerToGame(state, { id, name, color }) {
  if (state.players[id]) throw new GameRuleError('ALREADY_IN_GAME')
  if (state.phase === 'GAME_OVER') throw new GameRuleError('GAME_OVER')
  const next = structuredClone(state)
  next.players[id] = { id, name, color, pos: 0, cash: rulesOf(next).startingCash, jail: null, jailCards: 0, bankrupt: false }
  next.order.push(id)
  return { state: next, events: [{ type: 'PLAYER_JOINED', playerId: id }] }
}
