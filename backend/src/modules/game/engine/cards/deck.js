// Card decks: data loading, validation and the deck mechanics (shuffle / draw / return).
// Card DATA lives in chance.json / chest.json (id + effect, no text).
// Card TEXT lives in shared/src/locales/<lang>/cards.js, keyed by card id.
import { createRequire } from 'node:module'
import { PLACEHOLDER, locales } from '@monopoly/shared'

const require = createRequire(import.meta.url)

// deck name -> tile type that draws from it (see rules.js resolveLanding)
export const DECKS = {
  chance: require('./chance.json'),
  chest: require('./chest.json')
}

export const CARDS_BY_ID = {}
export const DECK_OF_CARD = {}
for (const [deck, cards] of Object.entries(DECKS)) {
  for (const card of cards) {
    CARDS_BY_ID[card.id] = card
    DECK_OF_CARD[card.id] = deck
  }
}

// Values available to a card text besides the effect's own params (see cardParams in effects.js)
export const EXTRA_TEXT_PARAMS = ['salary']

// Fail fast at startup (like board.js): a typo in a card must never reach a game.
export function validateCards(effectTypes) {
  const errors = []
  const seen = new Set()
  for (const [deck, cards] of Object.entries(DECKS)) {
    for (const card of cards) {
      if (seen.has(card.id)) errors.push(`duplicate card id ${card.id}`)
      seen.add(card.id)
      if (!card.id.startsWith(`${deck}.`)) errors.push(`${card.id}: id must start with "${deck}."`)
      if (!effectTypes.includes(card.effect?.type)) {
        errors.push(`${card.id}: unknown effect type "${card.effect?.type}"`)
      }
      const { type: _type, ...params } = card.effect ?? {}
      const allowed = new Set([...Object.keys(params), ...EXTRA_TEXT_PARAMS])
      for (const [lang, { cards: texts }] of Object.entries(locales)) {
        const text = texts[card.id]
        if (typeof text !== 'string') {
          errors.push(`${card.id}: missing "${lang}" translation`)
          continue
        }
        for (const [, key] of text.matchAll(PLACEHOLDER)) {
          if (!allowed.has(key)) errors.push(`${card.id} [${lang}]: unknown placeholder {${key}}`)
        }
      }
    }
  }
  for (const [lang, { cards: texts }] of Object.entries(locales)) {
    for (const id of Object.keys(texts)) {
      if (!CARDS_BY_ID[id]) errors.push(`"${lang}" has a text for unknown card ${id}`)
    }
  }
  if (errors.length) throw new Error(`Invalid cards:\n - ${errors.join('\n - ')}`)
}

export function shuffle(items, rng) {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

// deck name -> array of card ids; index 0 is the top of the deck
export const createDecks = (rng) =>
  Object.fromEntries(
    Object.entries(DECKS).map(([name, cards]) => [name, shuffle(cards.map((c) => c.id), rng)])
  )

// Games saved before decks existed get them lazily on the first draw.
const decksOf = (state, rng) => (state.secret.decks ??= createDecks(rng))

export function drawCardId(state, deckName, rng) {
  const deck = decksOf(state, rng)[deckName]
  return deck.shift()
}

export const returnToBottom = (state, deckName, cardId, rng) =>
  decksOf(state, rng)[deckName].push(cardId)

// A "Get Out of Jail Free" card goes back to the bottom of its own deck once it is used.
export function returnJailCard(state, player, rng = Math.random) {
  const cardId = player.jailCardIds?.pop()
  if (cardId) returnToBottom(state, DECK_OF_CARD[cardId], cardId, rng)
}
