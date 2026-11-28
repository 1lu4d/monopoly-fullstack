import { createGame, applyAction } from '../../backend/src/modules/game/engine/index.js'
import { toPublicState } from '../../backend/src/modules/game/game.serializer.js'

export const players = [
  { id: 'a', name: 'Anna', color: 'red' },
  { id: 'b', name: 'Bob', color: 'blue' },
  { id: 'c', name: 'Cat', color: 'green' }
]
export const room = (extra = {}) => ({
  id: 'abcd1234', hostId: 'a', status: 'lobby', players,
  settings: { liquidation: 'sell', evenBuilding: true, buildingSupply: 'classic', auction: 'realtime', auctionSeconds: 10, trading: true, startingCash: 1500, maxPlayers: 6 },
  banned: [], ...extra
})
export const stateFor = (viewer, tweak = () => {}) => {
  const g = createGame(players)
  tweak(g)
  return toPublicState(g, viewer)
}
export { createGame, applyAction, toPublicState }

export function stubMatchMedia(width) {
  window.matchMedia = (query) => {
    const min = Number(/min-width:\s*(\d+)px/.exec(query)?.[1] ?? 0)
    return { matches: width >= min, media: query, addEventListener() {}, removeEventListener() {} }
  }
}
