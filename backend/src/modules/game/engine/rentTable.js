// Public rent table of a tile (for the "tile details" window). Keys are translated on the client
// (shared/src/locales/<lang>/tiles.js -> rent.*).
import { COMPANY_MULTIPLIER, PLANE_BASE_RENT } from './rules.js'

export function rentTable(tile) {
  if (tile.type === 'property') {
    const [base, h1, h2, h3, h4, hotel] = tile.rent
    return [
      { key: 'base', amount: base },
      { key: 'set', amount: base * 2 },
      { key: 'house1', amount: h1 },
      { key: 'house2', amount: h2 },
      { key: 'house3', amount: h3 },
      { key: 'house4', amount: h4 },
      { key: 'hotel', amount: hotel }
    ]
  }
  if (tile.type === 'plane') {
    return [1, 2, 3, 4].map((n) => ({ key: `plane${n}`, amount: PLANE_BASE_RENT * 2 ** (n - 1) }))
  }
  if (tile.type === 'company') {
    return [1, 2].map((n) => ({ key: `company${n}`, multiplier: COMPANY_MULTIPLIER[n] }))
  }
  return null
}
