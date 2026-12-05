import { useRef, useState } from 'react';
import { ACTIONS } from '@monopoly/shared';
import { byColor } from '../../../lib/assets.js';
import { useGameStore } from '../gameStore.js';

const STEP = 10; // the slider moves in tens; the exact amount is typed in ($1 steps)

// "Деньги: $120 из $1500": click the amount and type an exact value. Enter / click away applies it
// (whole dollars, clamped to 0..max), Escape cancels.
function CashEditor({ cash, max, onCash }) {
  const [draft, setDraft] = useState(null); // null: the amount is shown, a string: it is being typed
  const cancelled = useRef(false);

  function commit() {
    if (draft === null) return;
    if (cancelled.current) { cancelled.current = false; return; }
    const typed = Math.round(Number(draft));
    setDraft(null);
    if (draft.trim() !== '' && Number.isFinite(typed)) onCash(Math.min(max, Math.max(0, typed)));
  }

  return (
    <span className="trade-cash-line">
      Деньги:{' '}
      {draft === null ? (
        <button type="button" className="trade-cash-value" title="Нажмите, чтобы ввести точную сумму" onClick={() => { cancelled.current = false; setDraft(String(cash)); }}>${cash}</button>
      ) : (
        <span className="trade-cash-edit">
          $<input
            type="number"
            className="trade-cash-input"
            aria-label="Точная сумма"
            min="0"
            max={max}
            step="1"
            inputMode="numeric"
            autoFocus
            value={draft}
            onFocus={(event) => event.target.select()}
            onChange={(event) => setDraft(event.target.value)}
            onBlur={commit}
            onKeyDown={(event) => {
              if (event.key === 'Enter') { event.preventDefault(); commit(); }
              if (event.key === 'Escape') { event.stopPropagation(); cancelled.current = true; setDraft(null); }
            }}
          />
        </span>
      )}{' '}
      <small>из ${max}</small>
    </span>
  );
}

function Column({ title, cash, max, onCash, assets, selected, onToggle, jailCards, jailSelected, onJail }) {
  return (
    <div className="trade-column">
      <h3>{title}</h3>
      <div className="trade-slider">
        <CashEditor cash={cash} max={max} onCash={onCash} />
        <input type="range" aria-label="Деньги" min="0" max={max} step={STEP} value={cash} onChange={(event) => onCash(Number(event.target.value))} />
      </div>
      {assets.length === 0 && jailCards === 0 ? <p className="muted">Нет недвижимости.</p> : (
        <ul className="trade-tiles">
          {assets.map((asset) => (
            <li key={asset.id}>
              <button
                type="button"
                className={`trade-tile ${selected.includes(asset.id) ? 'is-selected' : ''}`}
                disabled={!asset.tradable}
                title={asset.tradable ? undefined : 'Сначала продайте все постройки этого цвета'}
                aria-pressed={selected.includes(asset.id)}
                onClick={() => onToggle(asset.id)}
              >
                <i style={{ backgroundColor: `var(--property-${asset.color ?? 'neutral'})` }} />
                {asset.name}
              </button>
            </li>
          ))}
          {/* Get Out of Jail Free cards: all alike, selected one by one, always last */}
          {Array.from({ length: jailCards }, (_, index) => (
            <li key={`jail-${index}`}>
              <button
                type="button"
                className={`trade-tile is-jail-card ${index < jailSelected ? 'is-selected' : ''}`}
                aria-pressed={index < jailSelected}
                onClick={() => onJail(index < jailSelected ? index : index + 1)}
              >
                <i />Выход из тюрьмы
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// Step 1: pick the partner. Step 2: build the offer (what I give / what I ask for).
// counterOf: the proposal being answered. The dialog then starts from the same deal seen from my
// side (what they asked of me I give, what they offered I get), I edit it and send it back; the
// server declines the original and creates the new one in one step.
export function TradeDialog({ game, sendAction, pendingAction, counterOf, onClose }) {
  const error = useGameStore((state) => state.error);
  const me = game.players[game.you];
  const usable = (ids, ownerId) => ids.filter((id) => {
    const asset = game.assets.find((item) => item.id === id);
    return asset && asset.ownerId === ownerId && asset.tradable;
  });
  const [partnerId, setPartnerId] = useState(counterOf ? counterOf.fromId : null);
  const [offerCash, setOfferCash] = useState(counterOf ? Math.min(counterOf.request.cash, me.cash) : 0);
  const [requestCash, setRequestCash] = useState(counterOf ? Math.min(counterOf.offer.cash, game.players[counterOf.fromId].cash) : 0);
  const [offerTiles, setOfferTiles] = useState(counterOf ? usable(counterOf.request.tiles, game.you) : []);
  const [requestTiles, setRequestTiles] = useState(counterOf ? usable(counterOf.offer.tiles, counterOf.fromId) : []);
  const [offerJail, setOfferJail] = useState(counterOf ? Math.min(counterOf.request.jailCards ?? 0, me.jailCards) : 0);
  const [requestJail, setRequestJail] = useState(counterOf ? Math.min(counterOf.offer.jailCards ?? 0, game.players[counterOf.fromId].jailCards) : 0);

  const partners = Object.values(game.players).filter((player) => player.id !== game.you && !player.bankrupt);
  const toggle = (setter) => (id) => setter((list) => (list.includes(id) ? list.filter((item) => item !== id) : [...list, id]));
  const partner = partnerId ? game.players[partnerId] : null;
  const empty = offerCash + requestCash + offerTiles.length + requestTiles.length + offerJail + requestJail === 0;

  async function submit() {
    const offer = { cash: offerCash, tiles: offerTiles, jailCards: offerJail };
    const request = { cash: requestCash, tiles: requestTiles, jailCards: requestJail };
    const sent = counterOf
      ? await sendAction(ACTIONS.TRADE_COUNTER, { tradeId: counterOf.id, offer, request })
      : await sendAction(ACTIONS.TRADE_CREATE, { toId: partnerId, offer, request });
    if (sent) onClose();
  }

  return (
    <div className="trade-overlay" role="dialog" aria-modal="true" aria-label="Новый трейд" onClick={onClose}>
      <section className="trade-dialog" onClick={(event) => event.stopPropagation()}>
        {!partner ? (
          <>
            <h2>С кем обмен?</h2>
            {partners.length === 0 ? <p className="muted">Нет игроков для обмена.</p> : (
              <ul className="trade-partners">
                {partners.map((player) => (
                  <li key={player.id}>
                    <button type="button" onClick={() => setPartnerId(player.id)}>
                      <i style={{ backgroundColor: player.color }} />
                      <strong>{player.name}</strong>
                      <span>${player.cash}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <button type="button" className="ghost-button" onClick={onClose}>Отмена</button>
          </>
        ) : (
          <>
            <h2>{counterOf ? `Встречное предложение для ${partner.name}` : `Обмен с ${partner.name}`}</h2>
            {counterOf && <p className="muted">Исходное предложение будет отклонено.</p>}
            <div className="trade-columns">
              <Column
                title="Вы отдаёте"
                cash={offerCash}
                max={me.cash}
                onCash={setOfferCash}
                assets={game.assets.filter((asset) => asset.ownerId === game.you).sort(byColor)}
                selected={offerTiles}
                onToggle={toggle(setOfferTiles)}
                jailCards={me.jailCards}
                jailSelected={offerJail}
                onJail={setOfferJail}
              />
              <Column
                title="Вы получаете"
                cash={requestCash}
                max={partner.cash}
                onCash={setRequestCash}
                assets={game.assets.filter((asset) => asset.ownerId === partnerId).sort(byColor)}
                selected={requestTiles}
                onToggle={toggle(setRequestTiles)}
                jailCards={partner.jailCards}
                jailSelected={requestJail}
                onJail={setRequestJail}
              />
            </div>
            {error && <p className="error-banner" role="alert">{error}</p>}
            <div className="trade-dialog-buttons">
              {!counterOf && <button type="button" className="ghost-button" onClick={() => setPartnerId(null)}>Назад</button>}
              <button type="button" className="ghost-button" onClick={onClose}>Отмена</button>
              <button type="button" className="secondary-button" disabled={empty || !!pendingAction} onClick={submit}>{counterOf ? 'Предложить взамен' : 'Предложить'}</button>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
