import { useEffect, useState } from 'react';
import { ACTIONS } from '@monopoly/shared';
import { getUserMessage } from '../../../lib/userMessage.js';
import { useGameStore } from '../gameStore.js';
import { TradeDialog } from './TradeDialog.jsx';

function Side({ label, side, assets }) {
  const tiles = side.tiles.map((id) => assets.find((asset) => asset.id === id)).filter(Boolean);
  const jail = side.jailCards ?? 0;
  const nothing = side.cash === 0 && tiles.length === 0 && jail === 0;
  return (
    <div className="trade-side">
      <span className="trade-side-label">{label}</span>
      {side.cash > 0 && <b className="trade-cash">${side.cash}</b>}
      {tiles.map((asset) => (
        <span className="trade-chip" key={asset.id}>
          <i style={{ backgroundColor: `var(--property-${asset.color ?? 'neutral'})` }} />
          {asset.name}
        </span>
      ))}
      {jail > 0 && <span className="trade-chip is-jail">Выход из тюрьмы{jail > 1 ? ` ×${jail}` : ''}</span>}
      {nothing && <span className="muted">ничего</span>}
    </div>
  );
}

// The area with all open trades (everyone sees all of them) + the "create trade" button.
export function TradesPanel({ game, sendAction, pendingAction }) {
  const [dialog, setDialog] = useState(null); // null | {} (new trade) | { counterOf: trade }
  const flash = useGameStore((state) => state.flashTrades);
  const auction = game.phase === 'AUCTION';
  const nameOf = (id) => game.players[id]?.name ?? '—';

  // no trading during an auction: close the dialog when one starts
  useEffect(() => { if (auction) setDialog(null); }, [auction]);

  const answer = (type, trade) => sendAction(type, { tradeId: trade.id });

  return (
    <section className="sidebar-card trades-card">
      <div className="sidebar-title"><h2>Обмен</h2><span>{game.trades.length}</span></div>
      <button
        className="trade-create-button"
        disabled={!game.canTrade || !!pendingAction}
        onClick={() => { useGameStore.getState().setError(''); setDialog({}); }}
      >
        ＋ Создать трейд
      </button>
      {game.trades.length === 0 ? <p className="muted small-copy">Активных предложений нет.</p> : (
        <ul className="trade-list">
          {[...game.trades].sort((a, b) => b.id - a.id).map((trade) => ( // newest first
            <li key={trade.id} className={`trade-item ${flash.includes(trade.id) ? 'trade-flash' : ''} ${trade.toId === game.you ? 'is-for-me' : ''}`}>
              <div className="trade-parties">
                <i style={{ backgroundColor: game.players[trade.fromId]?.color }} />
                <strong>{nameOf(trade.fromId)}</strong>
                <span>→</span>
                <i style={{ backgroundColor: game.players[trade.toId]?.color }} />
                <strong>{nameOf(trade.toId)}</strong>
              </div>
              <Side label="Отдаёт" side={trade.offer} assets={game.assets} />
              <Side label="Просит взамен" side={trade.request} assets={game.assets} />
              {trade.problem && <p className="trade-problem">{getUserMessage({ code: trade.problem })}</p>}
              {(trade.canAccept || trade.canDecline || trade.canCancel) && (
                <div className="trade-buttons">
                  {trade.toId === game.you && (
                    <>
                      <button className="secondary-button" disabled={!trade.canAccept || !!pendingAction} onClick={() => answer(ACTIONS.TRADE_ACCEPT, trade)}>Принять</button>
                      <button className="counter-button" disabled={!trade.canCounter || !!pendingAction} title="Отклонить и предложить своё" onClick={() => { useGameStore.getState().setError(''); setDialog({ counterOf: trade }); }}>Встречное</button>
                      <button className="ghost-button" disabled={!trade.canDecline || !!pendingAction} onClick={() => answer(ACTIONS.TRADE_DECLINE, trade)}>Отклонить</button>
                    </>
                  )}
                  {trade.fromId === game.you && (
                    <button className="ghost-button" disabled={!trade.canCancel || !!pendingAction} onClick={() => answer(ACTIONS.TRADE_CANCEL, trade)}>Отменить</button>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {dialog && !auction && (
        <TradeDialog
          key={dialog.counterOf?.id ?? 'new'}
          game={game}
          sendAction={sendAction}
          pendingAction={pendingAction}
          counterOf={dialog.counterOf}
          onClose={() => setDialog(null)}
        />
      )}
    </section>
  );
}
