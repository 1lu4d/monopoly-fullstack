import { BOARD, isPurchasableAsset } from './engine/board.js'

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
    assets: BOARD.filter(isPurchasableAsset).map(
      ({ id, type, name, price, color }) => ({
        id,
        type,
        name,
        price,
        color,
        ownerId: state.owners[id] ?? null
      })
    ),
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
