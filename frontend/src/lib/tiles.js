// Which board tiles are special and what they are (names / texts: shared locales, "tiles").
export const SPECIAL_TILES = {
  0: 'start', 2: 'chest', 4: 'incometax', 7: 'chance', 10: 'jail', 17: 'chest',
  20: 'parking', 22: 'chance', 30: 'gotojail', 33: 'chest', 36: 'chance', 38: '100tax',
};

// Kept for the tiny-board mode / tests: a one-character mark of every special tile.
export const TILE_GLYPHS = {
  start: '★', chance: '?', chest: '✉', incometax: '$', '100tax': '$', jail: '⚿', parking: 'P', gotojail: '➜',
};

// Shown under the name of the tax tiles (mirrors the rules in the tile details texts).
export const TAX_AMOUNTS = { incometax: 200, '100tax': 100 };

export const CORNER_TILES = new Set([0, 10, 20, 30]);

// The board is an 11 x 11 grid of equal squares. Start is the TOP LEFT corner and the path runs
// clockwise: top row (left -> right), right column (down), bottom row (right -> left), left column (up).
export function positionFor(id) {
  if (id <= 10) return { gridRow: 1, gridColumn: 1 + id };
  if (id <= 20) return { gridRow: id - 9, gridColumn: 11 };
  if (id <= 30) return { gridRow: 11, gridColumn: 31 - id };
  return { gridRow: 41 - id, gridColumn: 1 };
}

// Which side of the board a tile stands on ("corner" for the four corners).
export function sideOf(id) {
  if (CORNER_TILES.has(id)) return 'corner';
  if (id < 10) return 'top';
  if (id < 20) return 'right';
  if (id < 30) return 'bottom';
  return 'left';
}

// Which icon a tile shows (null = none: streets are marked by their colour band).
export function iconFor(id, asset) {
  const special = SPECIAL_TILES[id];
  if (special) return special;
  if (asset?.type === 'plane') return 'plane';
  if (asset?.type === 'company') return id === 28 ? 'water' : 'electric';
  return null;
}

// Long words do not fit into a square tile: give them one place to break (a soft hyphen between
// two consonants near the middle). Short words and words without such a place stay as they are.
const VOWELS = 'aeiouyаеёиоуыэюя';
function softHyphenate(word) {
  if (word.length < 9) return word;
  const letters = [...word];
  const middle = letters.length / 2;
  let best = -1;
  for (let index = 3; index <= letters.length - 3; index += 1) {
    const before = letters[index - 1].toLowerCase();
    const after = letters[index].toLowerCase();
    if (VOWELS.includes(before) || VOWELS.includes(after)) continue;
    if (best < 0 || Math.abs(index - middle) <= Math.abs(best - middle)) best = index;
  }
  return best < 0 ? word : `${letters.slice(0, best).join('')}\u00AD${letters.slice(best).join('')}`;
}
export const softWrap = (label) => label.split(' ').map(softHyphenate).join(' ');
