import { BOARD, isPurchasableAsset } from './engine/board.js';

// The ONLY place where internal state becomes client-visible.
// Whitelist fields explicitly (never "copy state and delete secrets").
export function toPublicState(state, viewerId) {
  const owners = Object.fromEntries(
    Object.values(state.players).flatMap((player) => player.props.map((tileId) => [tileId, player.id])),
  );

  return {
    phase: state.phase,
    order: state.order,
    currentPlayerId: state.order[state.turn],
    dice: state.dice,
    assets: BOARD.filter(isPurchasableAsset).map(({ id, type, name, price }) => ({
      id,
      type,
      name,
      price,
      ownerId: owners[id] ?? null,
    })),
    players: Object.fromEntries(
      Object.entries(state.players).map(([id, p]) => [
        id,
        { id, name: p.name, color: p.color, pos: p.pos, cash: p.cash },
      ]),
    ),
    you: viewerId,
  };
}
