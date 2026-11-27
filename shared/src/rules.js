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
  // Auction of an unowned property the player did not buy:
  // 'realtime' = anyone bids at any time, every bid restarts the countdown (auctionSeconds);
  // 'turns'    = players bid or pass one after another, no timer;
  // 'off'      = no auctions, the property just stays unowned.
  auction: ['realtime', 'turns', 'off'],
  auctionSeconds: [5, 10, 15, 20, 30],
  // Trading between players (money and properties), also out of turn.
  trading: [true, false],
}

// Every bid raises the current price by one of these amounts.
export const AUCTION_RAISES = [5, 50, 100]

export const DEFAULT_RULES = Object.freeze({
  liquidation: 'sell',
  evenBuilding: true,
  buildingSupply: 'classic',
  auction: 'realtime',
  auctionSeconds: 10,
  trading: true,
})
