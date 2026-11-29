// Auctions of an unowned property. Two modes (rules.auction):
//   'realtime' - anyone bids whenever they want; each bid restarts the countdown; when
//                it runs out the highest bidder wins (see settleAuction in index.js).
//   'turns'    - players bid / pass one after another; the last bidder left wins.
// Bids are raises of the current price by one of AUCTION_RAISES and never exceed the bidder's cash.
// The player who starts the auction opens it with the smallest bid (the starter leads at first).
import { AUCTION_RAISES } from '@monopoly/shared'
import { BOARD, isPurchasableAsset } from './board.js'
import { GameRuleError, allowed } from './errors.js'
import { activePlayerIds, currentPlayer, ownerOf } from './selectors.js'
import { rulesOf } from './settings.js'

// ---------- checks (pure; shared by the actions and the serializer) ----------

export function assertCanStartAuction(state, playerId) {
  if (rulesOf(state).auction === 'off') throw new GameRuleError('AUCTION_DISABLED')
  const tile = BOARD[state.players[playerId].pos]
  if (!isPurchasableAsset(tile)) throw new GameRuleError('NOT_LANDED_ON_ASSET')
  if (ownerOf(state, tile.id)) throw new GameRuleError('ASSET_OWNED')
  if (state.hasBought) throw new GameRuleError('ALREADY_BOUGHT')
  if (state.auctioned) throw new GameRuleError('ALREADY_AUCTIONED')
}

export function assertCanBid(state, playerId, raise, now) {
  const auction = state.auction
  if (state.phase !== 'AUCTION' || !auction) throw new GameRuleError('WRONG_PHASE')
  const player = state.players[playerId]
  if (!player || player.bankrupt) throw new GameRuleError('NOT_IN_GAME')
  if (!AUCTION_RAISES.includes(raise)) throw new GameRuleError('INVALID_RAISE')
  if (auction.mode === 'realtime') {
    if (now >= auction.endsAt) throw new GameRuleError('AUCTION_ENDED')
    if (auction.bidderId === playerId) throw new GameRuleError('ALREADY_HIGHEST')
  } else if (auction.turnId !== playerId) {
    throw new GameRuleError('NOT_YOUR_TURN')
  }
  if (player.cash < auction.bid + raise) throw new GameRuleError('INSUFFICIENT_CASH')
}

export function assertCanPass(state, playerId) {
  const auction = state.auction
  if (state.phase !== 'AUCTION' || !auction) throw new GameRuleError('WRONG_PHASE')
  if (auction.mode !== 'turns') throw new GameRuleError('PASS_NOT_ALLOWED')
  if (auction.turnId !== playerId) throw new GameRuleError('NOT_YOUR_TURN')
}

// raises this player could make right now (for the client's buttons)
export const availableRaises = (state, playerId, now) =>
  AUCTION_RAISES.filter((raise) => allowed(assertCanBid, state, playerId, raise, now))

// ---------- flow ----------

export function startAuction(state, ctx) {
  const starter = currentPlayer(state)
  const rules = rulesOf(state)
  // Whoever starts the auction opens it with the smallest bid, so the property always goes to
  // someone. (A starter with less than that can't pay it and opens with no bid.)
  const opening = Math.min(...AUCTION_RAISES)
  const opens = starter.cash >= opening
  const auction = {
    tileId: starter.pos,
    starterId: starter.id,
    mode: rules.auction,
    bid: opens ? opening : 0,
    bidderId: opens ? starter.id : null
  }
  if (rules.auction === 'realtime') {
    auction.endsAt = ctx.now + rules.auctionSeconds * 1000
  } else {
    // bidding order: the player after the starter first, the starter last
    const ids = activePlayerIds(state)
    const at = ids.indexOf(starter.id)
    auction.order = [...ids.slice(at + 1), ...ids.slice(0, at + 1)]
    auction.passed = []
    auction.turnId = null
  }
  state.auction = auction
  state.phase = 'AUCTION'
  state.auctioned = true // this landing is handled: no buying / second auction afterwards
  ctx.events.push({
    type: 'AUCTION_STARTED',
    tileId: auction.tileId,
    starterId: starter.id,
    mode: auction.mode,
    endsAt: auction.endsAt ?? null
  })
  if (opens) {
    ctx.events.push({ type: 'AUCTION_BID', playerId: starter.id, raise: opening, bid: opening, opening: true })
  }
  if (auction.mode === 'turns') advanceTurns(state, ctx, starter.id)
}

export function placeBid(state, ctx, playerId, raise) {
  const auction = state.auction
  assertCanBid(state, playerId, raise, ctx.now)
  auction.bid += raise
  auction.bidderId = playerId
  ctx.events.push({ type: 'AUCTION_BID', playerId, raise, bid: auction.bid })
  if (auction.mode === 'realtime') {
    auction.endsAt = ctx.now + rulesOf(state).auctionSeconds * 1000 // every bid restarts the clock
  } else {
    advanceTurns(state, ctx, playerId)
  }
}

export function passAuction(state, ctx, playerId) {
  assertCanPass(state, playerId)
  state.auction.passed.push(playerId)
  ctx.events.push({ type: 'AUCTION_PASSED', playerId, auto: false })
  advanceTurns(state, ctx, playerId)
}

// turns mode: skip players who can't afford the smallest raise, then either hand the turn
// to the next player or finish when nobody (but the highest bidder) is left.
function advanceTurns(state, ctx, actorId) {
  const auction = state.auction
  const smallest = Math.min(...AUCTION_RAISES)
  for (const id of auction.order) {
    if (id === auction.bidderId || auction.passed.includes(id)) continue
    if (state.players[id].cash < auction.bid + smallest) {
      auction.passed.push(id)
      ctx.events.push({ type: 'AUCTION_PASSED', playerId: id, auto: true })
    }
  }
  const askable = auction.order.filter(
    (id) => id !== auction.bidderId && !auction.passed.includes(id)
  )
  if (askable.length === 0) return finishAuction(state, ctx)
  const at = auction.order.indexOf(actorId)
  for (let step = 1; step <= auction.order.length; step++) {
    const id = auction.order[(at + step) % auction.order.length]
    if (askable.includes(id)) {
      auction.turnId = id
      return undefined
    }
  }
  return undefined
}

// The highest bidder pays the bank and gets the property; no bids -> it stays unowned.
// Afterwards the starter continues their turn (phase ACTION).
export function finishAuction(state, ctx) {
  const { tileId, bid, bidderId } = state.auction
  const winner = bidderId ? state.players[bidderId] : null
  if (winner && winner.cash >= bid) {
    winner.cash -= bid
    state.owners[tileId] = winner.id
    ctx.events.push({ type: 'AUCTION_WON', playerId: winner.id, tileId, price: bid })
  } else {
    ctx.events.push({ type: 'AUCTION_UNSOLD', tileId })
  }
  state.auction = null
  state.phase = 'ACTION'
}

// A player left the game while an auction runs. If they started it or lead it the auction is
// cancelled (unsold); otherwise they just drop out of the bidding.
export function removeBidder(state, ctx, playerId) {
  const auction = state.auction
  if (state.phase !== 'AUCTION' || !auction) return
  if (auction.starterId === playerId || auction.bidderId === playerId) {
    ctx.events.push({ type: 'AUCTION_UNSOLD', tileId: auction.tileId })
    state.auction = null
    state.phase = 'ACTION'
    return
  }
  if (auction.mode !== 'turns') return
  const wasTurn = auction.turnId === playerId
  const at = auction.order.indexOf(playerId)
  auction.passed = auction.passed.filter((id) => id !== playerId)
  if (!wasTurn) {
    auction.order = auction.order.filter((id) => id !== playerId)
    return
  }
  // it was their turn: hand it on from their place in the order, then drop them
  const next = [...auction.order.slice(at + 1), ...auction.order.slice(0, at)].find(
    (id) => id !== auction.bidderId && !auction.passed.includes(id) && id !== playerId
  )
  auction.order = auction.order.filter((id) => id !== playerId)
  if (next) auction.turnId = next
  else finishAuction(state, ctx)
}

export const isAuctionDue = (state, now) =>
  state.phase === 'AUCTION' && state.auction?.mode === 'realtime' && now >= state.auction.endsAt
