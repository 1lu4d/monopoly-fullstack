import { SPECIAL_TILES, TILE_GLYPHS } from '../../../lib/tiles.js';
import { text } from '../../../lib/i18n.js';
import { BuildingMarks } from './BuildingMarks.jsx';

function positionFor(index) {
  if (index <= 10) return { gridRow: 11, gridColumn: 11 - index };
  if (index <= 20) return { gridRow: 21 - index, gridColumn: 1 };
  if (index <= 30) return { gridRow: 1, gridColumn: index - 19 };
  return { gridRow: index - 29, gridColumn: 11 };
}

const CORNERS = new Set([0, 10, 20, 30]);

// The board is always square and scales with its container: all sizes inside are in container
// units (cqw), so it never gets cropped. On a very small board the tile texts are hidden
// (only colours and glyphs stay); tapping a tile opens its details.
// children = the centre of the board (logo, dice, the turn button).
export function Board({ players, assets, offline = {}, onSelectTile, children }) {
  const assetsById = new Map(assets.map((asset) => [asset.id, asset]));
  const playersByPosition = Object.values(players).filter((player) => !player.bankrupt).reduce((grouped, player) => {
    if (!grouped.has(player.pos)) grouped.set(player.pos, []);
    grouped.get(player.pos).push(player);
    return grouped;
  }, new Map());

  return (
    <section className="board" aria-label="Игровое поле">
      <div className="board-center">{children}</div>
      {Array.from({ length: 40 }, (_, id) => {
        const asset = assetsById.get(id);
        const special = SPECIAL_TILES[id];
        const label = asset?.name ?? (special ? text(`tiles.special.${special}`) : `#${id}`);
        return (
          <button
            type="button"
            className={`board-tile ${asset ? 'asset-tile' : 'special-tile'} ${CORNERS.has(id) ? 'corner-tile' : ''}`}
            style={positionFor(id)}
            key={id}
            title={label}
            data-glyph={special ? TILE_GLYPHS[special] : undefined}
            onClick={() => onSelectTile?.(id)}
          >
            {asset && <i className={`tile-band property-color-${asset.color ?? 'neutral'}`} />}
            {asset?.buildings > 0 && <BuildingMarks level={asset.buildings} />}
            <span className="tile-number">{id}</span>
            <strong>{label}</strong>
            {asset && <small>${asset.price}</small>}
            <span className="tile-tokens">
              {(playersByPosition.get(id) ?? []).map((player) => <span key={player.id} className={offline[player.id] ? 'is-offline' : ''} style={{ backgroundColor: player.color }} title={player.name}>{player.name.slice(0, 1).toUpperCase()}</span>)}
            </span>
          </button>
        );
      })}
    </section>
  );
}
