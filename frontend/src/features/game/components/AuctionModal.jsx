import { useEffect, useMemo, useState } from 'react';
import { ACTIONS, AUCTION_RAISES } from '@monopoly/shared';

// The auction window. It covers the whole screen, so nothing else can be clicked, but that is
// only a convenience: the server rejects every other action while the phase is AUCTION.
export function AuctionModal({ game, sendAction, pendingAction }) {
  const { auction } = game;
  const realtime = auction?.mode === 'realtime';

  // The countdown runs against the SERVER clock (our clock may be off).
  const clockOffset = useMemo(() => game.serverTime - Date.now(), [game.serverTime]);
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!realtime) return undefined;
    const timer = setInterval(() => setTick((value) => value + 1), 200);
    return () => clearInterval(timer);
  }, [realtime]);

  if (!auction) return null;
  const asset = game.assets.find((item) => item.id === auction.tileId);
  const me = game.players[game.you];
  const nameOf = (id) => game.players[id]?.name ?? '—';
  const remaining = realtime ? Math.max(0, auction.endsAt - (Date.now() + clockOffset)) : 0;
  const total = (game.rules?.auctionSeconds ?? 10) * 1000;

  return (
    <div className="auction-overlay" role="dialog" aria-modal="true" aria-label="Аукцион">
      <section className="auction-card">
        <p className="eyebrow">АУКЦИОН · {realtime ? 'В РЕАЛЬНОМ ВРЕМЕНИ' : 'ПО ОЧЕРЕДИ'}</p>
        <h2 className="auction-title">
          <i style={{ backgroundColor: `var(--property-${asset?.color ?? 'neutral'})` }} />
          {asset?.name}
        </h2>
        <p className="muted">Цена в банке ${asset?.price} · аукцион начал {nameOf(auction.starterId)}</p>

        <div className="auction-bid">
          <span>{auction.bidderId ? 'Текущая ставка' : 'Ставок пока нет'}</span>
          <strong>${auction.bid}</strong>
          {auction.bidderId && (
            <span className="auction-leader">
              {auction.bidderId === game.you ? 'Лидируете вы' : `Лидирует ${nameOf(auction.bidderId)}`}
            </span>
          )}
        </div>

        {realtime ? (
          <div className="auction-timer" aria-live="off">
            <div className="auction-timer-bar"><span style={{ width: `${Math.min(100, (remaining / total) * 100)}%` }} /></div>
            <span>{remaining > 0 ? `${Math.ceil(remaining / 1000)} с` : 'Подводим итоги…'}</span>
          </div>
        ) : (
          <p className="auction-turn">
            {auction.turnId === game.you ? 'Ваш ход: поднимите ставку или спасуйте' : `Ходит ${nameOf(auction.turnId)}`}
            {auction.passed.length > 0 && <span className="muted"> · пасуют: {auction.passed.map(nameOf).join(', ')}</span>}
          </p>
        )}

        <div className="auction-actions">
          {AUCTION_RAISES.map((raise) => (
            <button
              key={raise}
              className="bid-button"
              disabled={!auction.myRaises.includes(raise) || !!pendingAction}
              onClick={() => sendAction(ACTIONS.AUCTION_BID, { raise })}
            >
              +${raise}
              <small>→ ${auction.bid + raise}</small>
            </button>
          ))}
        </div>
        {!realtime && (
          <button className="danger-button" disabled={!auction.canPass || !!pendingAction} onClick={() => sendAction(ACTIONS.AUCTION_PASS)}>
            Пас
          </button>
        )}
        <p className="muted">Ваши деньги: ${me?.cash}</p>
      </section>
    </div>
  );
}
