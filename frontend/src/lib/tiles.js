// Which board tiles are special and what they are (names / texts: shared locales, "tiles").
export const SPECIAL_TILES = {
  0: 'start', 2: 'chest', 4: 'incometax', 7: 'chance', 10: 'jail', 17: 'chest',
  20: 'parking', 22: 'chance', 30: 'gotojail', 33: 'chest', 36: 'chance', 38: '100tax',
};

// Shown instead of the name when the board is too small for text.
export const TILE_GLYPHS = {
  start: '★', chance: '?', chest: '✉', incometax: '$', '100tax': '$', jail: '⚿', parking: 'P', gotojail: '➜',
};
