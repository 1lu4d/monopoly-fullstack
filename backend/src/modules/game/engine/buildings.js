// Houses and hotels. Pure checks (throw GameRuleError) shared by the actions and the
// serializer (which tells the client what is allowed, so the client holds no rules).
import { BOARD } from './board.js'
import { GameRuleError } from './errors.js'
import { HOTEL_LEVEL, buildingLevel, colorSet, ownerOf, ownsFullSet } from './selectors.js'
import { rulesOf, supplyOf } from './settings.js'

export const sellPrice = (tile) => Math.floor(tile.housecost / 2)

export const hasBuildingsInSet = (state, tile) =>
  tile.type === 'property' && colorSet(tile.color).some((t) => buildingLevel(state, t.id) > 0)

// houses / hotels currently on the board (all players) -> what is left in the bank
export function buildingsInUse(state) {
  let houses = 0
  let hotels = 0
  for (const level of Object.values(state.buildings ?? {})) {
    if (level === HOTEL_LEVEL) hotels += 1
    else houses += level
  }
  return { houses, hotels }
}

const propertyOf = (tileId) => {
  const tile = BOARD[tileId]
  if (!tile || tile.type !== 'property') throw new GameRuleError('NOT_BUILDABLE')
  return tile
}

export function assertCanBuild(state, playerId, tileId) {
  const tile = propertyOf(tileId)
  if (ownerOf(state, tileId) !== playerId) throw new GameRuleError('NOT_OWNER')
  if (!ownsFullSet(state, playerId, tile.color)) throw new GameRuleError('NEED_FULL_SET')
  const level = buildingLevel(state, tileId)
  if (level >= HOTEL_LEVEL) throw new GameRuleError('MAX_BUILDINGS')
  const levels = colorSet(tile.color).map((t) => buildingLevel(state, t.id))
  if (rulesOf(state).evenBuilding && level > Math.min(...levels)) {
    throw new GameRuleError('BUILD_EVENLY')
  }
  const used = buildingsInUse(state)
  const supply = supplyOf(state)
  if (level === HOTEL_LEVEL - 1) {
    if (used.hotels >= supply.hotels) throw new GameRuleError('NO_HOTELS_LEFT')
  } else if (used.houses >= supply.houses) {
    throw new GameRuleError('NO_HOUSES_LEFT')
  }
  if (state.players[playerId].cash < tile.housecost) throw new GameRuleError('INSUFFICIENT_CASH')
}

export function assertCanSellBuilding(state, playerId, tileId) {
  const tile = propertyOf(tileId)
  if (ownerOf(state, tileId) !== playerId) throw new GameRuleError('NOT_OWNER')
  const level = buildingLevel(state, tileId)
  if (level < 1) throw new GameRuleError('NO_BUILDINGS')
  const levels = colorSet(tile.color).map((t) => buildingLevel(state, t.id))
  if (rulesOf(state).evenBuilding && level < Math.max(...levels)) {
    throw new GameRuleError('SELL_EVENLY')
  }
  // a hotel turns back into 4 houses, which must be available in the bank
  if (level === HOTEL_LEVEL) {
    const used = buildingsInUse(state)
    if (used.houses + (HOTEL_LEVEL - 1) > supplyOf(state).houses) {
      throw new GameRuleError('NOT_ENOUGH_HOUSES')
    }
  }
}

// true / false instead of throwing (for the serializer)
export function allowed(check, ...args) {
  try {
    check(...args)
    return true
  } catch (error) {
    if (error instanceof GameRuleError) return false
    throw error
  }
}
