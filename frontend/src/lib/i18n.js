import { DEFAULT_LOCALE, interpolate, locales } from '@monopoly/shared';

// The server sends ids + params only; every client renders the text in its own language.
// To switch language later: setLocale('en') (e.g. from a language picker) and re-render.
export function getLocale() {
  try {
    const saved = localStorage.getItem('locale');
    if (saved && saved in locales) return saved;
  } catch { /* storage unavailable */ }
  return DEFAULT_LOCALE;
}

export function setLocale(lang) {
  if (!(lang in locales)) return;
  try { localStorage.setItem('locale', lang); } catch { /* storage unavailable */ }
}

export function cardText(cardId, params) {
  const template = locales[getLocale()]?.cards[cardId] ?? locales[DEFAULT_LOCALE].cards[cardId];
  return template ? interpolate(template, params) : cardId;
}
