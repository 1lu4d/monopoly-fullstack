import { BOARD, isPurchasableAsset } from './engine/board.js'
import {
  allowed,
  assertCanBuild,
  assertCanSellBuilding,
  hasBuildingsInSet
} from './engine/buildings.js'
import { assertCanStartAuction, availableRaises } from './engine/auction.js'
import { assertCanProposeTrade, assertCanTrade, tradeProblem } from './engine/trades.js'
import { buildingLevel } from './engine/selectors.js'
import { rulesOf } from './engine/settings.js'
import { rentTable } from './engine/rentTable.js'

// The ONLY place where internal state becomes client-visible.
// Whitelist fields explicitly (never "copy state and delete secrets").
export function toPublicState(state, viewerId, now = Date.now()) {
  const myTurn = state.order[state.turn] === viewerId
  const auction = state.auction
  return {
    serverTime: now, // lets the client show a countdown against the server's clock
    phase: state.phase,
    order: state.order,
    currentPlayerId: state.order[state.turn],
    dice: state.dice,
    extraRoll: state.extraRoll,
    hasBought: !!state.hasBought,
    auctioned: !!state.auctioned,
    // "Auction" button under "Buy": decided here, not on the client
    canAuction:
      myTurn && state.phase === 'ACTION' && allowed(assertCanStartAuction, state, viewerId),
    auction: auction
      ? {
          tileId: auction.tileId,
          starterId: auction.starterId,
          mode: auction.mode,
          bid: auction.bid,
          bidderId: auction.bidderId,
          endsAt: auction.endsAt ?? null, // realtime
          turnId: auction.turnId ?? null, // turns
          passed: auction.passed ?? [],
          myRaises: availableRaises(state, viewerId, now), // raises this viewer may make now
          canPass: auction.mode === 'turns' && auction.turnId === viewerId
        }
      : null,
    winnerId: state.winnerId,
    debt: state.debt
      ? {
          playerId: state.debt.playerId,
          amount: state.debt.amount,
          creditorId: state.debt.creditorId
        }
      : null,
    rules: rulesOf(state),
    // Trades are public. The can* flags say what THIS viewer may do with each of them.
    canTrade: allowed(assertCanProposeTrade, state, viewerId),
    trades: (state.trades ?? []).map((trade) => {
      const open = allowed(assertCanTrade, state, viewerId)
      const problem = tradeProblem(state, trade)
      return {
        id: trade.id,
        fromId: trade.fromId,
        toId: trade.toId,
        offer: trade.offer,
        request: trade.request,
        problem, // why it can't be accepted right now (error code) or null
        canAccept: open && viewerId === trade.toId && problem === null,
        canDecline: open && viewerId === trade.toId,
        canCounter: viewerId === trade.toId && allowed(assertCanProposeTrade, state, viewerId),
        canCancel: open && viewerId === trade.fromId
      }
    }),
    // can* flags are computed here, so the client never needs to know the rules
    assets: BOARD.filter(isPurchasableAsset).map((tile) => {
      const { id, type, name, price, color, housecost } = tile
      const ownerId = state.owners[id] ?? null
      return {
        id,
        type,
        name,
        price,
        color,
        housecost: housecost ?? null,
        rentTable: rentTable(tile),
        ownerId,
        buildings: buildingLevel(state, id),
        canSell: ownerId === viewerId && !hasBuildingsInSet(state, tile),
        tradable: !hasBuildingsInSet(state, tile), // houses / hotels in the colour set block trading
        canBuild:
          myTurn &&
          ['ROLL', 'ACTION'].includes(state.phase) &&
          allowed(assertCanBuild, state, viewerId, id),
        canSellBuilding:
          myTurn &&
          ['ROLL', 'ACTION', 'DEBT'].includes(state.phase) &&
          allowed(assertCanSellBuilding, state, viewerId, id)
      }
    }),
    players: Object.fromEntries(
      Object.entries(state.players).map(([id, p]) => [
        id,
        {
          id,
          name: p.name,
          color: p.color,
          pos: p.pos,
          cash: p.cash,
          inJail: !!p.jail,
          jailCards: p.jailCards,
          bankrupt: p.bankrupt,
          left: !!p.left // removed from the game (disconnected too long)
        }
      ])
    ),
    you: viewerId
  }
}
