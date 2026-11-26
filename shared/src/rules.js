// Game rule settings. This is the contract for the future "room settings" screen:
// the host picks a value for each key (from RULE_OPTIONS) before the game starts and the
// chosen object goes to createGame(players, rng, rules). Unlisted keys / values are rejected.
// To add an option: add it here, read it in the engine through state.rules, add a test.
export const RULE_OPTIONS = {
  // What a player can do with a property to get cash.
  // 'sell'  = sell it back to the bank for half the price (the property becomes unowned).
  // TODO(mortgage): add 'mortgage' here once MORTGAGE / UNMORTGAGE actions exist.
  liquidation: ['sell'],
  // Houses must be built (and sold) evenly across a colour set.
  evenBuilding: [true, false],
  // 'classic' = 32 houses and 12 hotels in the bank; 'unlimited' = no shortage.
  buildingSupply: ['classic', 'unlimited'],
}

export const DEFAULT_RULES = Object.freeze({
  liquidation: 'sell',
  evenBuilding: true,
  buildingSupply: 'classic',
})
