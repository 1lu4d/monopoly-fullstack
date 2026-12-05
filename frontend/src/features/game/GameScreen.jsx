import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ACTIONS } from '@monopoly/shared';
import { byColor } from '../../lib/assets.js';
import { text } from '../../lib/i18n.js';
import { describeEvent } from './describeEvent.js';
import { useGameStore } from './gameStore.js';
import { AuctionModal } from './components/AuctionModal.jsx';
import { Board } from './components/Board.jsx';
import { BuildingMarks } from './components/BuildingMarks.jsx';
import { CardModal } from './components/CardModal.jsx';
import { ChatDock } from './components/Chat.jsx';
import { Dice } from './components/Dice.jsx';
import { Money } from './components/Money.jsx';
import { OfflineBadge } from './components/OfflineBadge.jsx';
import { SpectatorNotice } from './SeatGate.jsx';
import { SettingsPanel } from './components/SettingsPanel.jsx';
import { TileDetails } from './components/TileDetails.jsx';
import { TradesPanel } from './components/TradesPanel.jsx';

// The centre of the board: logo (top left), the dice and ONE button: roll / roll again / end turn.
function BoardCenter({ game, offline, myTurn, currentPlayer, winner, pendingAction, sendAction }) {
  const rollKey = useGameStore((state) => state.rollKey);

  // After a double the turn goes on: "end turn" and the next roll are one click.
  async function rollAgain() {
    if (!(await sendAction(ACTIONS.END_TURN))) return;
    if (useGameStore.getState().game?.phase === 'ROLL') await sendAction(ACTIONS.ROLL_DICE);
  }

  let control;
  if (winner) {
    control = <p className="board-status">{winner.name} победил!</p>;
  } else if (game.phase === 'ROLL' && myTurn) {
    control = <button className="board-button" disabled={!!pendingAction} onClick={() => sendAction(ACTIONS.ROLL_DICE)}>Бросить кубики</button>;
  } else if (game.phase === 'ACTION' && myTurn) {
    control = game.extraRoll
      ? <button className="board-button" disabled={!!pendingAction} onClick={rollAgain}>Бросить ещё раз</button>
      : <button className="board-button" disabled={!!pendingAction} onClick={() => sendAction(ACTIONS.END_TURN)}>Завершить ход</button>;
  } else if (game.phase === 'DEBT') {
    control = <p className="board-status">{game.debt?.playerId === game.you ? 'Погасите долг' : `${game.players[game.debt?.playerId]?.name ?? 'Игрок'} гасит долг`}</p>;
  } else if (game.phase === 'AUCTION') {
    control = <p className="board-status">Идёт аукцион</p>;
  } else {
    control = <p className="board-status">Ходит {currentPlayer?.name}</p>;
  }

  return (
    <>
      <div className="board-logo"><strong>MONOPOLY</strong><span>Недвижимость — лучшая инвестиция</span></div>
      <Dice dice={game.dice} rollKey={rollKey} />
      <div className="board-control">{control}</div>
      <div className="board-center-players">
        {Object.values(game.players).filter((player) => !player.bankrupt).map((player) => <span key={player.id} className={`${player.id === game.currentPlayerId ? 'is-current' : ''} ${offline[player.id] ? 'is-offline' : ''}`} style={{ backgroundColor: player.color }} title={player.name}>{player.name.slice(0, 1).toUpperCase()}</span>)}
      </div>
    </>
  );
}

// Contextual actions of the player: leaving jail, the property they stand on, a debt.
function ActionPanel({ game, me, myTurn, pendingAction, sendAction }) {
  const currentAsset = game.assets.find((asset) => asset.id === me?.pos);
  const showJail = me?.inJail && game.phase === 'ROLL' && myTurn;
  const showLanded = game.phase === 'ACTION' && currentAsset && myTurn;
  const showDebt = game.phase === 'DEBT';
  if (!showJail && !showLanded && !showDebt) return null;
  const debtOwedByMe = game.debt?.playerId === game.you;

  return (
    <section className="sidebar-card action-panel">
      <div className="button-stack">
        {showJail && (
          <div className="jail-actions">
            <p>Вы в тюрьме. Заплатите штраф, используйте карту или бросьте кубики на дубль.</p>
            <button className="secondary-button" disabled={!!pendingAction || me.cash < 50} onClick={() => sendAction(ACTIONS.PAY_JAIL_FINE)}>Заплатить штраф ($50)</button>
            <button className="secondary-button" disabled={!!pendingAction || me.jailCards < 1} onClick={() => sendAction(ACTIONS.USE_JAIL_CARD)}>Использовать карту ({me.jailCards})</button>
          </div>
        )}
        {showLanded && (
          <div className="landed-card">
            <span className="eyebrow">ВЫ НА КЛЕТКЕ</span><strong>{currentAsset.name}</strong><span>Стоимость ${currentAsset.price}</span>
            {currentAsset.ownerId === null ? (
              game.hasBought
                ? <span className="muted">В этот ход вы уже покупали недвижимость.</span>
                : game.auctioned
                  ? <span className="muted">Эта клетка уже выставлялась на аукцион.</span>
                  : (
                    <>
                      <button className="secondary-button" disabled={!!pendingAction || me.cash < currentAsset.price} onClick={() => sendAction(ACTIONS.BUY_ASSET, { tileId: currentAsset.id })}>Купить за ${currentAsset.price}</button>
                      {game.rules?.auction !== 'off' && (
                        <button className="auction-button" disabled={!game.canAuction || !!pendingAction} onClick={() => sendAction(ACTIONS.START_AUCTION)}>Выставить на аукцион</button>
                      )}
                      {game.rules?.auction !== 'off' && <span className="muted">{me.cash < currentAsset.price ? 'Не хватает денег: можно только выставить на аукцион. ' : ''}{game.rules?.auctionMandatory !== false && 'Если завершить ход, не купив клетку, она уйдёт на аукцион.'}</span>}
                    </>
                  )
            ) : <span className="muted">Владелец: {game.players[currentAsset.ownerId]?.name ?? 'другой игрок'}</span>}
          </div>
        )}
        {showDebt && (
          <div className="debt-notice" role="status">
            <strong>{debtOwedByMe ? 'Нужно погасить долг' : 'Игрок выплачивает долг'}</strong>
            <span>{game.debt?.amount ? `Сумма: $${game.debt.amount}` : 'Продайте актив или объявите банкротство.'}</span>
            {debtOwedByMe && <button className="danger-button" disabled={!!pendingAction} onClick={() => sendAction(ACTIONS.DECLARE_BANKRUPTCY)}>Объявить банкротство</button>}
          </div>
        )}
      </div>
    </section>
  );
}

export function GameScreen({ room, game, connection, error, pendingAction, sendAction, sendChat, takeSeat }) {
  const events = useGameStore((state) => state.events);
  const [details, setDetails] = useState(null); // what the details window shows: { tileId } or { jail: true }

  const myTurn = game.currentPlayerId === game.you;
  const me = game.players[game.you];
  const currentPlayer = game.players[game.currentPlayerId];
  const ownedAssets = game.assets.filter((asset) => asset.ownerId === game.you).sort(byColor);
  const jailCards = me?.jailCards ?? 0; // Get Out of Jail Free cards are listed after the properties
  const canSell = myTurn && ['ROLL', 'ACTION', 'DEBT'].includes(game.phase) && !pendingAction;
  const winner = game.winnerId ? game.players[game.winnerId] : null;
  const offline = room.offline ?? {};
  const spectator = !room.players.some((player) => player.id === game.you); // watching: no controls

  return (
    <main className="game-page">
      <CardModal players={game.players} />
      <AuctionModal game={game} sendAction={sendAction} pendingAction={pendingAction} />
      {details && <TileDetails tileId={details.tileId} jail={details.jail} game={game} onClose={() => setDetails(null)} />}
      <header className="topbar game-topbar">
        <Link className="wordmark" to="/"><span>M</span> MONOPOLY</Link>
        <div className="game-top-meta">
          <span className="room-code">КОМНАТА <strong>{room.id}</strong></span>
          <span className={`connection-label ${connection}`}><i />{connection === 'connected' ? 'В сети' : 'Переподключение…'}</span>
          <SpectatorNotice room={room} userId={game.you} takeSeat={takeSeat} />
        </div>
      </header>
      <div className="shell game-shell">
        <ChatDock roomId={room.id} sendChat={sendChat} />
        <section className="board-column">
          <Board players={game.players} assets={game.assets} offline={offline} onSelectTile={(id) => setDetails({ tileId: id })}>
            <BoardCenter game={game} offline={offline} myTurn={myTurn} currentPlayer={currentPlayer} winner={winner} pendingAction={pendingAction} sendAction={sendAction} />
          </Board>
        </section>
        <aside className="game-sidebar">
          <section className="sidebar-card">
            <div className="sidebar-title"><h2>Игроки</h2><span>{room.players.length}/{room.settings.maxPlayers}</span></div>
            {room.spectators > 0 && <p className="muted small-copy spectators-line">Наблюдают: {room.spectators}</p>}
            {Object.values(game.players).map((player) => (
              <article className={`game-player ${player.id === game.currentPlayerId ? 'active' : ''} ${player.bankrupt ? 'bankrupt' : ''}`} key={player.id}>
                <span className="player-avatar" style={{ backgroundColor: player.color }}>{player.name.slice(0, 1).toUpperCase()}</span>
                <div className="player-info"><strong>{player.name}{player.id === game.you && ' (вы)'}{offline[player.id] && <OfflineBadge deadline={offline[player.id]} serverTime={room.serverTime} />}</strong><span>{player.left ? 'Вышел из игры' : player.bankrupt ? 'Банкрот' : player.inJail ? 'В тюрьме' : `Клетка ${player.pos}`}</span></div>
                <strong className="cash-value"><Money value={game.debt?.playerId === player.id ? player.cash - game.debt.amount : player.cash} /></strong>
              </article>
            ))}
          </section>
          {!spectator && <ActionPanel game={game} me={me} myTurn={myTurn} pendingAction={pendingAction} sendAction={sendAction} />}
          {!spectator && <TradesPanel game={game} sendAction={sendAction} pendingAction={pendingAction} />}
          {!spectator && <section className="sidebar-card">
            <div className="sidebar-title"><h2>Ваши активы</h2><span>{ownedAssets.length + jailCards}</span></div>
            {ownedAssets.length + jailCards > 0 ? (
              <ul className="asset-list">{ownedAssets.map((asset) => (
                <li key={asset.id}>
                  <span><button type="button" className="asset-name" title="Показать карточку" onClick={() => setDetails({ tileId: asset.id })}><i style={{ backgroundColor: `var(--property-${asset.color ?? 'neutral'})` }} /><span className="asset-title">{asset.name}</span></button><BuildingMarks level={asset.buildings} /></span>
                  <div className="asset-actions">
                    {asset.type === 'property' && (
                      <>
                        <button disabled={!asset.canBuild || !!pendingAction} title={`Построить за $${asset.housecost}`} onClick={() => sendAction(ACTIONS.BUILD, { tileId: asset.id })}>＋ ${asset.housecost}</button>
                        <button disabled={!asset.canSellBuilding || !!pendingAction} title={`Продать постройку за $${Math.floor(asset.housecost / 2)}`} onClick={() => sendAction(ACTIONS.SELL_BUILDING, { tileId: asset.id })}>－ ${Math.floor(asset.housecost / 2)}</button>
                      </>
                    )}
                    <button disabled={!canSell || !asset.canSell} title={asset.canSell ? undefined : 'Сначала продайте все постройки этого цвета'} onClick={() => sendAction(ACTIONS.SELL_ASSET, { tileId: asset.id })}>Продать · ${Math.floor(asset.price / 2)}</button>
                  </div>
                </li>
              ))}{Array.from({ length: jailCards }, (_, index) => (
                <li key={`jail-${index}`} className="asset-jail">
                  <span><button type="button" className="asset-name" title="Показать карточку" onClick={() => setDetails({ jail: true })}><i className="jail-dot" />Выход из тюрьмы</button></span>
                </li>
              ))}</ul>
            ) : <p className="muted small-copy">Пока у вас нет недвижимости.</p>}
          </section>}
          <section className="sidebar-card event-card">
            <div className="sidebar-title"><h2>События</h2></div>
            {events.length ? <ul>{events.slice().reverse().map((event, index) => <li key={`${event.type}-${index}`}>{describeEvent(event, game.players, game.assets)}</li>)}</ul> : <p className="muted small-copy">События партии появятся здесь.</p>}
          </section>
          <details className="sidebar-card rules-card">
            <summary>{text('settings.rulesTitle')}</summary>
            <SettingsPanel settings={game.rules} editable={false} showPresets={false} />
          </details>
          {error && <p className="error-banner" role="alert">{error}</p>}
        </aside>
      </div>
    </main>
  );
}
