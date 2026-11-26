import { BOARD, isPurchasableAsset } from './engine/board.js'
import {
  allowed,
  assertCanBuild,
  assertCanSellBuilding,
  hasBuildingsInSet
} from './engine/buildings.js'
import { buildingLevel } from './engine/selectors.js'
import { rulesOf } from './engine/settings.js'

// The ONLY place where internal state becomes client-visible.
// Whitelist fields explicitly (never "copy state and delete secrets").
export function toPublicState(state, viewerId) {
  return {
    phase: state.phase,
    order: state.order,
    currentPlayerId: state.order[state.turn],
    dice: state.dice,
    extraRoll: state.extraRoll,
    hasBought: !!state.hasBought,
    winnerId: state.winnerId,
    debt: state.debt
      ? {
          playerId: state.debt.playerId,
          amount: state.debt.amount,
          creditorId: state.debt.creditorId
        }
      : null,
    rules: rulesOf(state),
    // can* flags are computed here, so the client never needs to know the rules
    assets: BOARD.filter(isPurchasableAsset).map((tile) => {
      const { id, type, name, price, color, housecost } = tile
      const ownerId = state.owners[id] ?? null
      const myTurn = state.order[state.turn] === viewerId
      return {
        id,
        type,
        name,
        price,
        color,
        housecost: housecost ?? null,
        ownerId,
        buildings: buildingLevel(state, id),
        canSell: ownerId === viewerId && !hasBuildingsInSet(state, tile),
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
          bankrupt: p.bankrupt
        }
      ])
    ),
    you: viewerId
  }
}
