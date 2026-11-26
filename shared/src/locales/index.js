// To add a language: create locales/<lang>/cards.js (same keys as ru) and register it here.
import ruCards from './ru/cards.js'
import enCards from './en/cards.js'

export const locales = {
  ru: { cards: ruCards },
  en: { cards: enCards }
}
