// What a card DOES. To add new behaviour: add a function to EFFECTS and use its name
// as "effect.type" in chance.json / chest.json (params = the rest of the effect object).
// Signature: (state, ctx, player, params, card) -- mutate state, push public events into ctx.events.
import { BOARD, BOARD_SIZE } from '../board.js'
import { activePlayerIds, countBuildings } from '../selectors.js'
import {
  GO_SALARY,
  charge,
  chargeSplit,
  moveAndResolve,
  resolveLanding,
  sendToJail
} from '../rules.js'
import { CARDS_BY_ID, drawCardId, returnToBottom, validateCards } from './deck.js'

const stepsForward = (from, to) => (to - from + BOARD_SIZE) % BOARD_SIZE

export const EFFECTS = {
  gain(state, ctx, player, { amount }) {
    player.cash += amount
  },

  pay(state, ctx, player, { amount }) {
    charge(state, ctx, player.id, amount) // not enough cash -> DEBT phase
  },

  // Move FORWARD to a tile; passing GO pays the salary.
  moveTo(state, ctx, player, { tile }) {
    moveAndResolve(state, ctx, player, stepsForward(player.pos, tile))
  },

  // Move forward to the nearest tile of a type (plane = railroad, company = utility).
  // The landing uses special rent: railroad x2, utility 10 x a fresh dice roll.
  moveToNearest(state, ctx, player, { tileType }) {
    let steps = 1
    while (BOARD[(player.pos + steps) % BOARD_SIZE].type !== tileType) steps++
    moveAndResolve(state, ctx, player, steps, { nearest: true })
  },

  // Move BACKWARD: never passes GO.
  moveBack(state, ctx, player, { steps }) {
    const from = player.pos
    player.pos = (from - steps + BOARD_SIZE) % BOARD_SIZE
    ctx.events.push({ type: 'MOVED', playerId: player.id, from, to: player.pos })
    resolveLanding(state, ctx, player)
  },

  goToJail(state, ctx, player) {
    sendToJail(state, ctx, player)
  },

  // The card leaves the deck and stays with the player until used (see returnJailCard).
  getJailCard(state, ctx, player, _params, card) {
    player.jailCards += 1
    ;(player.jailCardIds ??= []).push(card.id)
  },

  payEachPlayer(state, ctx, player, { amount }) {
    const payouts = activePlayerIds(state)
      .filter((id) => id !== player.id)
      .map((to) => ({ to, amount }))
    chargeSplit(state, ctx, player.id, payouts)
  },

  // Players who can't afford it pay everything they have (no debt phase out of turn).
  collectFromEachPlayer(state, ctx, player, { amount }) {
    for (const id of activePlayerIds(state)) {
      if (id === player.id) continue
      const payment = Math.min(amount, state.players[id].cash)
      state.players[id].cash -= payment
      player.cash += payment
    }
  },

  // No houses / hotels in the game yet: costs nothing until countBuildings is implemented.
  repairs(state, ctx, player, { house, hotel }) {
    const { houses, hotels } = countBuildings(state, player.id)
    const amount = houses * house + hotels * hotel
    if (amount > 0) charge(state, ctx, player.id, amount)
  }
}

validateCards(Object.keys(EFFECTS))

// Public params of a card event: the effect's own params + game constants used in texts.
const cardParams = ({ type: _type, ...params }) => ({ ...params, salary: GO_SALARY })

export function drawAndApply(state, ctx, player, deckName) {
  const cardId = drawCardId(state, deckName, ctx.rng)
  const card = CARDS_BY_ID[cardId]
  ctx.events.push({
    type: 'CARD_DRAWN',
    playerId: player.id,
    deck: deckName,
    cardId,
    params: cardParams(card.effect)
  })
  const { type, ...params } = card.effect
  // everything but a kept jail card goes straight to the bottom of the deck
  if (type !== 'getJailCard') returnToBottom(state, deckName, cardId, ctx.rng)
  EFFECTS[type](state, ctx, player, params, card)
}
