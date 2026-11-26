// Shared i18n helpers. Texts live in ./locales/<lang>/*.js; the server only ever
// sends ids + params, the client turns them into text for the player's language.
export const DEFAULT_LOCALE = 'ru'

// Placeholders look like {amount}; written as "${amount}" in a text they render as "$50".
export const PLACEHOLDER = /\{(\w+)\}/g

export const interpolate = (template, params = {}) =>
  template.replace(PLACEHOLDER, (match, key) => (key in params ? String(params[key]) : match))
