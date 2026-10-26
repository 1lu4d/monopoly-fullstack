import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
export const BOARD = require('./board.json');
export const BOARD_SIZE = 40;
const ASSET_TYPES = new Set(['property', 'plane', 'company']);

export const isPurchasableAsset = (tile) => ASSET_TYPES.has(tile.type);

if (
  !Array.isArray(BOARD) ||
  BOARD.length !== BOARD_SIZE ||
  BOARD.some((tile, id) => !tile || tile.id !== id || typeof tile.type !== 'string') ||
  BOARD.some(
    (tile) =>
      isPurchasableAsset(tile) &&
      (typeof tile.name !== 'string' || !Number.isInteger(tile.price) || tile.price <= 0),
  )
) {
  throw new Error(
    `Invalid board.json: expected ${BOARD_SIZE} sequential tiles and purchasable assets with names and positive integer prices`,
  );
}
