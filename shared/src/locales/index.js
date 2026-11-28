// To add a language: create locales/<lang>/{cards,settings,chat,tiles}.js (same keys as ru)
// and register it here.
import ruCards from './ru/cards.js'
import ruSettings from './ru/settings.js'
import ruChat from './ru/chat.js'
import ruTiles from './ru/tiles.js'
import enCards from './en/cards.js'
import enSettings from './en/settings.js'
import enChat from './en/chat.js'
import enTiles from './en/tiles.js'

export const locales = {
  ru: { cards: ruCards, settings: ruSettings, chat: ruChat, tiles: ruTiles },
  en: { cards: enCards, settings: enSettings, chat: enChat, tiles: enTiles }
}
