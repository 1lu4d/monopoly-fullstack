import { BuildingMarks } from './BuildingMarks.jsx';

const specialTiles = {
  0: 'Старт',
  2: 'Казна',
  4: 'Налог',
  7: 'Шанс',
  10: 'Тюрьма',
  17: 'Казна',
  20: 'Парковка',
  22: 'Шанс',
  30: 'В тюрьму',
  33: 'Казна',
  36: 'Шанс',
  38: 'Налог',
};

function positionFor(index) {
  if (index <= 10) return { gridRow: 11, gridColumn: 11 - index };
  if (index <= 20) return { gridRow: 21 - index, gridColumn: 1 };
  if (index <= 30) return { gridRow: 1, gridColumn: index - 19 };
  return { gridRow: index - 29, gridColumn: 11 };
}

export function Board({ players, assets }) {
  const assetsById = new Map(assets.map((asset) => [asset.id, asset]));
  const playersByPosition = Object.values(players).reduce((grouped, player) => {
    if (!grouped.has(player.pos)) grouped.set(player.pos, []);
    grouped.get(player.pos).push(player);
    return grouped;
  }, new Map());

  return (
    <section className="board" aria-label="Игровое поле">
      <div className="board-center">
        <span className="board-kicker">СОБИРАЙТЕ · ПОКУПАЙТЕ · ПОБЕЖДАЙТЕ</span>
        <strong>MONOPOLY</strong>
        <span>Недвижимость — лучшая инвестиция</span>
        <div className="board-center-players">
          {Object.values(players).map((player) => <span key={player.id} style={{ backgroundColor: player.color }} title={player.name}>{player.name.slice(0, 1).toUpperCase()}</span>)}
        </div>
      </div>
      {Array.from({ length: 40 }, (_, id) => {
        const asset = assetsById.get(id);
        const label = asset?.name ?? specialTiles[id] ?? `Клетка ${id}`;
        return (
          <div className={`board-tile ${asset ? 'asset-tile' : 'special-tile'} tile-${id}`} style={positionFor(id)} key={id} title={`${id}: ${label}`}>
            {asset && <i className={`tile-band property-color-${asset.color ?? 'neutral'}`} />}
            {asset?.buildings > 0 && <BuildingMarks level={asset.buildings} />}
            <span className="tile-number">{id}</span>
            <strong>{label}</strong>
            {asset && <small>${asset.price}</small>}
            <div className="tile-tokens">
              {(playersByPosition.get(id) ?? []).map((player) => <span key={player.id} style={{ backgroundColor: player.color }} title={player.name}>{player.name.slice(0, 1).toUpperCase()}</span>)}
            </div>
          </div>
        );
      })}
    </section>
  );
}
