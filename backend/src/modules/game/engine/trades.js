// Trades between players: money and properties, proposed and answered at any time
// (not only on your own turn) except while an auction is running.
//
// state.trades: [{ id, fromId, toId, offer, request }]
//   offer   = what the proposer GIVES   { cash, tiles: [tileId], jailCards }
//   request = what the proposer ASKS    { cash, tiles: [tileId], jailCards }
// (jailCards = number of Get Out of Jail Free cards; all of them look alike)
// Trades are public: every player sees every trade, only the two parties can act on it.
import { BOARD, isPurchasableAsset } from './board.js'
import { hasBuildingsInSet } from './buildings.js'
import { GameRuleError } from './errors.js'
import { ownerOf } from './selectors.js'
import { rulesOf } from './settings.js'

export const MAX_TRADES_PER_PLAYER = 5

// ---------- checks (pure; shared by the actions and the serializer) ----------

// May this player take part in trading right now?
export function assertCanTrade(state, playerId) {
  if (rulesOf(state).trading === false) throw new GameRuleError('TRADING_DISABLED')
  if (state.phase === 'AUCTION') throw new GameRuleError('AUCTION_IN_PROGRESS')
  const player = state.players[playerId]
  if (!player || player.bankrupt) throw new GameRuleError('NOT_IN_GAME')
}

export function assertCanProposeTrade(state, playerId) {
  assertCanTrade(state, playerId)
  const mine = (state.trades ?? []).filter((trade) => trade.fromId === playerId).length
  if (mine >= MAX_TRADES_PER_PLAYER) throw new GameRuleError('TOO_MANY_TRADES')
}

function side(raw) {
  const cash = raw?.cash ?? 0
  const tiles = raw?.tiles ?? []
  const jailCards = raw?.jailCards ?? 0
  const valid =
    Number.isInteger(cash) &&
    cash >= 0 &&
    Number.isInteger(jailCards) &&
    jailCards >= 0 &&
    Array.isArray(tiles) &&
    tiles.every(Number.isInteger) &&
    new Set(tiles).size === tiles.length
  if (!valid) throw new GameRuleError('INVALID_TRADE')
  return { cash, tiles: [...tiles].sort((a, b) => a - b), jailCards }
}

// Validates and normalises the payload of TRADE_CREATE.
export function parseTrade(payload) {
  return { toId: payload?.toId, offer: side(payload?.offer), request: side(payload?.request) }
}

const isActive = (state, id) => !!state.players[id] && !state.players[id].bankrupt

// Everything that must hold for the trade to be executed (checked when it is created
// and again when it is accepted: things change in between).
export function assertTradeHolds(state, { fromId, toId, offer, request }) {
  if (!isActive(state, fromId) || !isActive(state, toId) || fromId === toId) {
    throw new GameRuleError('INVALID_TRADE')
  }
  const items =
    offer.cash + request.cash + offer.tiles.length + request.tiles.length + offer.jailCards + request.jailCards
  if (items === 0) throw new GameRuleError('TRADE_EMPTY')
  for (const [tiles, ownerId] of [[offer.tiles, fromId], [request.tiles, toId]]) {
    for (const tileId of tiles) {
      const tile = BOARD[tileId]
      if (!tile || !isPurchasableAsset(tile)) throw new GameRuleError('NOT_PURCHASABLE_ASSET')
      if (ownerOf(state, tileId) !== ownerId) throw new GameRuleError('TRADE_NOT_OWNER')
      // like selling: the whole colour set must be free of houses / hotels first
      if (hasBuildingsInSet(state, tile)) throw new GameRuleError('TRADE_HAS_BUILDINGS')
    }
  }
  if (state.players[fromId].jailCards < offer.jailCards || state.players[toId].jailCards < request.jailCards) {
    throw new GameRuleError('TRADE_NO_JAIL_CARD')
  }
  if (state.players[fromId].cash < offer.cash) throw new GameRuleError('TRADE_PROPOSER_LACKS_CASH')
  if (state.players[toId].cash < request.cash) throw new GameRuleError('TRADE_RECIPIENT_LACKS_CASH')
}

export function findTrade(state, tradeId) {
  const trade = (state.trades ?? []).find((item) => item.id === tradeId)
  if (!trade) throw new GameRuleError('TRADE_NOT_FOUND')
  return trade
}

// Why a trade can't be accepted right now (error code) or null. Shown to everyone.
export function tradeProblem(state, trade) {
  try {
    assertTradeHolds(state, trade)
    return null
  } catch (error) {
    if (error instanceof GameRuleError) return error.code
    throw error
  }
}

// ---------- flow ----------

export function createTrade(state, ctx, fromId, payload) {
  assertCanProposeTrade(state, fromId)
  const { toId, offer, request } = parseTrade(payload)
  const trade = { id: state.nextTradeId ?? 1, fromId, toId, offer, request }
  assertTradeHolds(state, trade)
  state.nextTradeId = trade.id + 1
  state.trades ??= []
  state.trades.push(trade)
  ctx.events.push({ type: 'TRADE_CREATED', tradeId: trade.id, fromId, toId, offer, request })
  return trade
}

const removeTrade = (state, tradeId) => {
  state.trades = state.trades.filter((trade) => trade.id !== tradeId)
}

// The card ids travel with the cards, so a card returns to its own deck when it is used.
// Both sides are taken first and given afterwards, so a card that was just received is never
// handed straight back in a swap.
function takeJailCards(player, count) {
  const ids = []
  for (let i = 0; i < count; i++) {
    const id = player.jailCardIds?.pop()
    if (id) ids.push(id)
  }
  player.jailCards -= count
  return ids
}

function giveJailCards(player, ids, count) {
  player.jailCardIds = [...(player.jailCardIds ?? []), ...ids]
  player.jailCards += count
}

// Returns true once money / properties changed hands (the caller settles a possible debt).
export function acceptTrade(state, ctx, playerId, tradeId) {
  assertCanTrade(state, playerId)
  const trade = findTrade(state, tradeId)
  if (trade.toId !== playerId) throw new GameRuleError('NOT_TRADE_RECIPIENT')
  assertTradeHolds(state, trade)

  const from = state.players[trade.fromId]
  const to = state.players[trade.toId]
  from.cash += trade.request.cash - trade.offer.cash
  to.cash += trade.offer.cash - trade.request.cash
  for (const tileId of trade.offer.tiles) state.owners[tileId] = trade.toId
  for (const tileId of trade.request.tiles) state.owners[tileId] = trade.fromId
  const given = takeJailCards(from, trade.offer.jailCards)
  const received = takeJailCards(to, trade.request.jailCards)
  giveJailCards(to, given, trade.offer.jailCards)
  giveJailCards(from, received, trade.request.jailCards)
  removeTrade(state, tradeId)
  ctx.events.push({
    type: 'TRADE_ACCEPTED',
    tradeId,
    fromId: trade.fromId,
    toId: trade.toId,
    offer: trade.offer,
    request: trade.request
  })
}

export function declineTrade(state, ctx, playerId, tradeId) {
  assertCanTrade(state, playerId)
  const trade = findTrade(state, tradeId)
  if (trade.toId !== playerId) throw new GameRuleError('NOT_TRADE_RECIPIENT')
  removeTrade(state, tradeId)
  ctx.events.push({ type: 'TRADE_DECLINED', tradeId, playerId })
}

export function cancelTrade(state, ctx, playerId, tradeId) {
  assertCanTrade(state, playerId)
  const trade = findTrade(state, tradeId)
  if (trade.fromId !== playerId) throw new GameRuleError('NOT_TRADE_PROPOSER')
  removeTrade(state, tradeId)
  ctx.events.push({ type: 'TRADE_CANCELLED', tradeId, playerId, reason: 'cancelled' })
}

// Counter-offer: the recipient answers a proposal with a new one. The old trade is declined and
// a new one (recipient -> original proposer) is created in ONE step: if the new one is invalid
// nothing changes and the old proposal stays open. The partner can't be changed.
export function counterTrade(state, ctx, playerId, tradeId, payload) {
  assertCanTrade(state, playerId)
  const old = findTrade(state, tradeId)
  if (old.toId !== playerId) throw new GameRuleError('NOT_TRADE_RECIPIENT')
  removeTrade(state, tradeId)
  ctx.events.push({ type: 'TRADE_DECLINED', tradeId, playerId, countered: true })
  createTrade(state, ctx, playerId, { ...payload, toId: old.fromId })
}

// Runs after every action: a trade whose player went bankrupt or whose property changed
// hands (sold, traded elsewhere...) can never be accepted any more, so it is cancelled.
// Cash is NOT checked here: it changes all the time; acceptance checks it.
export function pruneTrades(state, ctx) {
  if (!state.trades?.length) return
  const keep = []
  for (const trade of state.trades) {
    const stale =
      !isActive(state, trade.fromId) ||
      !isActive(state, trade.toId) ||
      trade.offer.tiles.some((tileId) => ownerOf(state, tileId) !== trade.fromId) ||
      trade.request.tiles.some((tileId) => ownerOf(state, tileId) !== trade.toId)
    if (stale) ctx.events.push({ type: 'TRADE_CANCELLED', tradeId: trade.id, reason: 'invalid' })
    else keep.push(trade)
  }
  state.trades = keep
}
