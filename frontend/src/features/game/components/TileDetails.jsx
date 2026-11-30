import { useEffect } from 'react';
import { SPECIAL_TILES } from '../../../lib/tiles.js';
import { text } from '../../../lib/i18n.js';
import { BuildingMarks } from './BuildingMarks.jsx';

const levelKey = (level) => (level >= 5 ? 'hotel' : `house${level}`);

// Details of a tile (opened by clicking it on the board).
export function TileDetails({ tileId, jail = false, game, onClose }) {
  useEffect(() => {
    const onKey = (event) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const asset = jail ? null : game.assets.find((item) => item.id === tileId);
  const special = jail ? undefined : SPECIAL_TILES[tileId];
  const owner = asset?.ownerId ? game.players[asset.ownerId] : null;

  return (
    <div className="tile-overlay" role="dialog" aria-modal="true" onClick={onClose}>
      <article className="tile-popup" onClick={(event) => event.stopPropagation()}>
        {jail ? (
          <>
            <i className="tile-popup-band jail-band" />
            <h2>{text('tiles.jailCard.name')}</h2>
            <p className="muted">{text('tiles.jailCard.description')}</p>
          </>
        ) : asset ? (
          <>
            <i className={`tile-popup-band property-color-${asset.color ?? 'neutral'}`} />
            <h2>{asset.name}</h2>
            <dl className="tile-facts">
              <div><dt>{text('tiles.details.price')}</dt><dd>${asset.price}</dd></div>
              <div>
                <dt>{text('tiles.details.owner')}</dt>
                <dd>{owner ? <><i className="owner-dot" style={{ backgroundColor: owner.color }} />{owner.name}</> : text('tiles.details.noOwner')}</dd>
              </div>
              {asset.housecost != null && <div><dt>{text('tiles.details.houseCost')}</dt><dd>${asset.housecost}</dd></div>}
              {asset.buildings > 0 && (
                <div>
                  <dt>{text('tiles.details.buildings')}</dt>
                  <dd><BuildingMarks level={asset.buildings} /> {asset.buildings >= 5 ? text('tiles.details.hotel') : text('tiles.details.houses', { count: asset.buildings })}</dd>
                </div>
              )}
              <div><dt>{text('tiles.details.sellValue')}</dt><dd>${Math.floor(asset.price / 2)}</dd></div>
            </dl>
            {asset.rentTable && (
              <>
                <h3>{text('tiles.details.rent')}</h3>
                <ul className="rent-table">
                  {asset.rentTable.map((row) => (
                    <li key={row.key} className={asset.buildings > 0 && row.key === levelKey(asset.buildings) ? 'is-current' : ''}>
                      <span>{text(`tiles.rent.${row.key}`, { multiplier: row.multiplier })}</span>
                      {row.amount != null && <strong>${row.amount}</strong>}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </>
        ) : (
          <>
            <h2>{special ? text(`tiles.special.${special}`) : `#${tileId}`}</h2>
            {special && <p className="muted">{text(`tiles.description.${special}`)}</p>}
          </>
        )}
        <button type="button" className="secondary-button" onClick={onClose}>{text('tiles.details.close')}</button>
      </article>
    </div>
  );
}
