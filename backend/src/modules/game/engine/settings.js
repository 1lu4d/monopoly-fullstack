// Rule settings of a game (see shared/src/rules.js for the options the host can pick from).
import { DEFAULT_RULES, RULE_OPTIONS, isValidOption } from '@monopoly/shared'
import { GameRuleError } from './errors.js'

export const BUILDING_SUPPLY = {
  classic: { houses: 32, hotels: 12 },
  unlimited: { houses: Infinity, hotels: Infinity }
}

// Validates the host's choices; missing keys fall back to the defaults.
export function createRules(overrides = {}) {
  for (const [key, value] of Object.entries(overrides)) {
    if (!isValidOption(RULE_OPTIONS[key], value)) throw new GameRuleError('INVALID_RULES')
  }
  return { ...DEFAULT_RULES, ...overrides }
}

// Games saved before settings existed have no state.rules.
export const rulesOf = (state) => state.rules ?? DEFAULT_RULES
export const supplyOf = (state) => BUILDING_SUPPLY[rulesOf(state).buildingSupply]
