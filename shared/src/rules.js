// Room settings. This is the contract for the room settings panel AND for the engine:
// the host picks a value for each key before the game starts; the server validates it here
// and the rule part goes to createGame(players, rng, rules). Unknown keys / values are rejected.
// To add a setting: add it to RULE_OPTIONS (game rule) or LOBBY_OPTIONS (room only), give it a
// default, list it in SETTINGS_UI, add texts to locales/<lang>/settings.js, read it in the
// engine through state.rules, and add a test.
//
// An option is either a list of allowed values or a numeric range { min, max, step }.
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
  // true  = a player who ends the turn without buying the unowned property they stand on
  //         (refusing to buy it at the market price) triggers an auction automatically;
  // false = the property just stays unowned; an auction starts only with the "Auction" button.
  auctionMandatory: [true, false],
  // Trading between players (money and properties), also out of turn.
  trading: [true, false],
  // Money every player starts with.
  startingCash: { min: 500, max: 10000, step: 100 },
}

// Settings that belong to the room, not to the game rules.
export const LOBBY_OPTIONS = {
  maxPlayers: { min: 2, max: 6, step: 1 },
}

export const SETTINGS_OPTIONS = { ...RULE_OPTIONS, ...LOBBY_OPTIONS }

export const DEFAULT_RULES = Object.freeze({
  liquidation: 'sell',
  evenBuilding: true,
  buildingSupply: 'classic',
  auction: 'realtime',
  auctionSeconds: 10,
  auctionMandatory: true,
  trading: true,
  startingCash: 1500,
})

export const DEFAULT_SETTINGS = Object.freeze({ ...DEFAULT_RULES, maxPlayers: 6 })

// Presets the host can apply in one click. They hold game RULES only: the room options
// (LOBBY_OPTIONS, e.g. maxPlayers) are independent of presets and never touched by them.
// More presets can be added later.
export const PRESETS = { classic: { ...DEFAULT_RULES } }

// What the settings panel shows, in order. `control`: toggle | choice | range.
// `visibleWhen`: show only when another setting has this value (or one of these values). liquidation is not listed
// on purpose: it has a single value until mortgages exist.
export const SETTINGS_UI = [
  { key: 'maxPlayers', control: 'range' },
  { key: 'startingCash', control: 'range', format: 'money' },
  { key: 'evenBuilding', control: 'toggle' },
  { key: 'buildingSupply', control: 'choice' },
  { key: 'trading', control: 'toggle' },
  { key: 'auction', control: 'choice' },
  { key: 'auctionSeconds', control: 'choice', format: 'seconds', visibleWhen: { auction: 'realtime' } },
  { key: 'auctionMandatory', control: 'toggle', visibleWhen: { auction: ['realtime', 'turns'] } },
]

export const isRange = (option) => !Array.isArray(option)

export function isValidOption(option, value) {
  if (!option) return false
  if (Array.isArray(option)) return option.includes(value)
  return Number.isInteger(value) && value >= option.min && value <= option.max
}

// Every bid raises the current price by one of these amounts.
export const AUCTION_RAISES = [5, 50, 100]

// Chat limits (the server enforces them, the client uses them for the input).
export const CHAT_MAX_LENGTH = 200
export const CHAT_HISTORY_SIZE = 100

// A seated player who loses the connection has this long to come back before they are
// removed from the room (lobby) or from the game (they can only watch afterwards).
export const DISCONNECT_GRACE_MS = 60_000
// How many people may watch one room at the same time.
export const MAX_SPECTATORS = 20
