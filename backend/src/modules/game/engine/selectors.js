import { BOARD } from './board.js'

export const currentPlayerId = (state) => state.order[state.turn]
export const currentPlayer = (state) => state.players[currentPlayerId(state)]
export const activePlayerIds = (state) =>
  state.order.filter((id) => !state.players[id].bankrupt)

// state.owners (tileId -> playerId) is the single source of truth for ownership
export const ownerOf = (state, tileId) => state.owners[tileId] ?? null
export const tilesOwnedBy = (state, playerId) =>
  Object.keys(state.owners)
    .map(Number)
    .filter((tileId) => state.owners[tileId] === playerId)
export const countOwned = (state, playerId, type) =>
  tilesOwnedBy(state, playerId).filter((id) => BOARD[id].type === type).length
export const ownsFullSet = (state, playerId, color) =>
  BOARD.filter((t) => t.type === 'property' && t.color === color).every(
    (t) => ownerOf(state, t.id) === playerId
  )
//export const countHouses = (state, playedId, type) =>
//  tilesOwnedBy(state, playerId)
