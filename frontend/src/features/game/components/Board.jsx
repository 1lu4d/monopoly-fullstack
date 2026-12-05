import { useRef } from 'react';
import { CORNER_TILES, SPECIAL_TILES, TAX_AMOUNTS, TILE_GLYPHS, iconFor, positionFor, sideOf, softWrap } from '../../../lib/tiles.js';
import { text } from '../../../lib/i18n.js';
import { useGameStore } from '../gameStore.js';
import { BuildingMarks } from './BuildingMarks.jsx';
import { ROLL_MS } from './Dice.jsx';
import { TileIcon } from './TileIcon.jsx';

// The board is always a square of 11 x 11 equal square tiles and scales with its container: every
// size inside is a fraction of one tile (--u in styles.css), so the texts scale together with the
// board and nothing gets cropped. START is the top left corner, the path runs clockwise.
// A street has a colour band on the side that faces the centre; houses and hotels stand on it.
// On a very small board the texts are hidden (colours, bands and icons stay); tap a tile for details.
// Player tokens live in ONE layer above the tiles (not inside them), so a token that changes its
// tile glides straight to the new place instead of being cut off by the old or the new tile.
// children = the centre of the board (logo, dice, the turn button).
export function Board({ players, assets, offline = {}, onSelectTile, children }) {
  const assetsById = new Map(assets.map((asset) => [asset.id, asset]));
  const alive = Object.values(players).filter((player) => !player.bankrupt);
  const playersByPosition = alive.reduce((grouped, player) => {
    if (!grouped.has(player.pos)) grouped.set(player.pos, []);
    grouped.get(player.pos).push(player);
    return grouped;
  }, new Map());

  // After a dice roll the tokens wait until the dice have landed.
  const rollKey = useGameStore((state) => state.rollKey);
  const roll = useRef({ key: rollKey, at: 0 });
  if (roll.current.key !== rollKey) roll.current = { key: rollKey, at: Date.now() };
  const wait = Math.max(0, ROLL_MS - (Date.now() - roll.current.at));

  return (
    <section className="board" aria-label="Игровое поле">
      <div className="board-center">{children}</div>
      {Array.from({ length: 40 }, (_, id) => {
        const asset = assetsById.get(id);
        const special = SPECIAL_TILES[id];
        const label = asset?.name ?? (special ? text(`tiles.special.${special}`) : `#${id}`);
        const owner = asset?.ownerId ? players[asset.ownerId] : null;
        const isStreet = asset?.type === 'property';
        const icon = iconFor(id, asset);
        const classes = ['board-tile', asset ? 'asset-tile' : 'special-tile', `side-${sideOf(id)}`];
        if (CORNER_TILES.has(id)) classes.push('corner-tile');
        if (isStreet) classes.push('street-tile');
        if (special) classes.push(`special-${special}`);
        if (owner) classes.push('is-owned');
        return (
          <button
            type="button"
            className={classes.join(' ')}
            style={{ ...positionFor(id), ...(owner ? { '--owner': owner.color } : null) }}
            key={id}
            title={label}
            data-glyph={special ? TILE_GLYPHS[special] : undefined}
            onClick={() => onSelectTile?.(id)}
          >
            {isStreet && <i className={`tile-band property-color-${asset.color ?? 'neutral'}`}><BuildingMarks level={asset.buildings} /></i>}
            {owner && <i className="tile-owner" />}
            <span className="tile-icon-slot">{icon && <TileIcon kind={icon} />}</span>
            <strong className="tile-name">{softWrap(label)}</strong>
            {asset && <small className="tile-price">${asset.price}</small>}
            {TAX_AMOUNTS[special] && <small className="tile-price">${TAX_AMOUNTS[special]}</small>}
          </button>
        );
      })}
      <div className="board-tokens">
        {alive.map((player) => {
          const group = playersByPosition.get(player.pos);
          const index = group.indexOf(player);
          const line = Math.floor(index / 3);
          const inLine = Math.min(3, group.length - line * 3);
          const { gridRow, gridColumn } = positionFor(player.pos);
          const asset = assetsById.get(player.pos);
          const anchor = asset?.type === 'property' ? (sideOf(player.pos) === 'bottom' ? 'anchor-street-low' : 'anchor-street') : 'anchor-icon';
          // position in tile units: the middle of the tile (+ a little shift when several players share it)
          const x = gridColumn - 0.5 + (index % 3 - (inLine - 1) / 2) * 0.22 - 0.12;
          const y = gridRow - 1 + line * 0.22 - 0.12;
          return (
            <span
              key={player.id}
              className={`board-token ${anchor}${offline[player.id] ? ' is-offline' : ''}`}
              style={{ backgroundColor: player.color, '--x': x, '--y': y, '--delay': `${wait}ms` }}
              title={player.name}
            >
              {player.name.slice(0, 1).toUpperCase()}
            </span>
          );
        })}
      </div>
    </section>
  );
}
