import { useParams, Link } from 'react-router-dom';
import { ACTIONS } from '@monopoly/shared';
import { useAuthStore } from '../auth/authStore.js';
import { useGameSocket } from './useGameSocket.js';
import { useGameStore } from './gameStore.js';
import { Board } from './components/Board.jsx';
import { CardModal } from './components/CardModal.jsx';
import { BuildingMarks } from './components/BuildingMarks.jsx';
import { AuctionModal } from './components/AuctionModal.jsx';
import { TradesPanel } from './components/TradesPanel.jsx';
import { Money } from './components/Money.jsx';
import { cardText } from '../../lib/i18n.js';

const colorOrder = (asset) => (asset.type === 'property' ? asset.color : asset.type === 'plane' ? 100 : 101);
const byColor = (a, b) => colorOrder(a) - colorOrder(b) || a.id - b.id;

const phaseNames = { ROLL: 'Бросок кубиков', ACTION: 'Действие', DEBT: 'Долг', AUCTION: 'Аукцион', GAME_OVER: 'Игра завершена' };
const eventNames = {
  DICE_ROLLED: 'бросил кубики',
  PASSED_GO: 'прошёл через старт и получил $200',
  MOVED: 'переместился по полю',
  SENT_TO_JAIL: 'отправлен в тюрьму',
  LEFT_JAIL: 'вышел из тюрьмы',
  RENT_CHARGED: 'заплатил аренду',
  TAX_CHARGED: 'заплатил налог',
  ASSET_BOUGHT: 'купил актив',
  ASSET_SOLD: 'продал актив',
  BUILDING_BUILT: 'построил',
  BUILDING_SOLD: 'продал',
  AUCTION_STARTED: 'начал аукцион',
  AUCTION_BID: 'делает ставку',
  AUCTION_PASSED: 'пасует',
  AUCTION_WON: 'выиграл аукцион',
  AUCTION_UNSOLD: 'аукцион завершён без ставок',
  TRADE_CREATED: 'предложил обмен',
  TRADE_ACCEPTED: 'обмен принят',
  TRADE_DECLINED: 'отклонил обмен',
  TRADE_CANCELLED: 'обмен отменён',
  DEBT_CREATED: 'получил долг',
  DEBT_PAID: 'погасил долг',
  BANKRUPT: 'объявил банкротство',
  TURN_ENDED: 'завершил ход',
  CARD_DRAWN: 'вытянул карточку',
  EXTRA_ROLL: 'выбросил дубль и ходит ещё раз',
  GAME_OVER: 'победил в игре',
};

function describeEvent(event, players, assets) {
  const playerName = players[event.playerId]?.name;
  const prefix = playerName ? `${playerName} ` : '';
  const name = eventNames[event.type] ?? event.type.replaceAll('_', ' ').toLowerCase();
  if (event.type === 'DICE_ROLLED') return `${prefix}${name}: ${event.dice.join(' + ')}`;
  if (event.type === 'RENT_CHARGED') return `${players[event.from]?.name} заплатил аренду $${event.amount}`;
  if (event.type === 'TAX_CHARGED') return `${prefix}${name} $${event.amount}`;
  if (event.type === 'ASSET_BOUGHT') return `${prefix}${name} за $${event.price}`;
  if (event.type === 'ASSET_SOLD') return `${prefix}${name} за $${event.amount}`;
  if (event.type === 'DEBT_CREATED') return `${prefix}${name} $${event.amount}`;
  if (event.type === 'BUILDING_BUILT') return `${prefix}${name} ${event.level === 5 ? 'отель' : 'дом'} на ${assets.find((asset) => asset.id === event.tileId)?.name} за $${event.cost}`;
  if (event.type === 'BUILDING_SOLD') return `${prefix}${name} ${event.level === 4 ? 'отель' : 'дом'} на ${assets.find((asset) => asset.id === event.tileId)?.name} за $${event.amount}`;
  if (event.type === 'AUCTION_STARTED') return `${players[event.starterId]?.name} выставил ${assets.find((asset) => asset.id === event.tileId)?.name} на аукцион`;
  if (event.type === 'AUCTION_BID') return `${prefix}${name}: $${event.bid}`;
  if (event.type === 'AUCTION_PASSED') return `${prefix}${event.auto ? 'не может поднять ставку и выбывает' : name}`;
  if (event.type === 'AUCTION_WON') return `${prefix}${name}: ${assets.find((asset) => asset.id === event.tileId)?.name} за $${event.price}`;
  if (event.type === 'AUCTION_UNSOLD') return `Аукцион: ${assets.find((asset) => asset.id === event.tileId)?.name} остался без владельца`;
  if (event.type === 'TRADE_CREATED') return `${players[event.fromId]?.name} предложил обмен игроку ${players[event.toId]?.name}`;
  if (event.type === 'TRADE_ACCEPTED') return `${players[event.toId]?.name} принял обмен с ${players[event.fromId]?.name}`;
  if (event.type === 'TRADE_DECLINED') return `${prefix}${name} отклонил предложение обмена${event.countered ? ' и ответил встречным' : ''}`;
  if (event.type === 'TRADE_CANCELLED') return event.reason === 'invalid' ? `Обмен №${event.tradeId} отменён: условия больше не выполняются` : `${prefix}${name} отменил своё предложение обмена`;
  if (event.type === 'CARD_DRAWN') return `${prefix}${name}: ${cardText(event.cardId, event.params)}`;
  return `${prefix}${name}`;
}

export function GamePage() {
  const { roomId } = useParams();
  const { sendAction } = useGameSocket(roomId);
  const room = useGameStore((state) => state.room);
  const game = useGameStore((state) => state.game);
  const events = useGameStore((state) => state.events);
  const error = useGameStore((state) => state.error);
  const connection = useGameStore((state) => state.connection);
  const pendingAction = useGameStore((state) => state.pendingAction);
  const user = useAuthStore((state) => state.user);

  if (connection !== 'connected' || !room) {
    return (
      <main className="waiting-page">
        <div className="waiting-card">
          <span className={`connection-dot ${connection}`} />
          <p className="eyebrow">КОМНАТА {roomId}</p>
          <h1>{error ? 'Не удалось подключиться' : 'Подключаемся к игре…'}</h1>
          {error && <p className="error-banner" role="alert">{error}</p>}
          {connection === 'disconnected' && <button className="secondary-button" onClick={() => window.location.reload()}>Попробовать снова</button>}
          <Link className="text-link" to="/">Вернуться в лобби</Link>
        </div>
      </main>
    );
  }

  if (!game) {
    const isHost = room.hostId === user?.id;
    return (
      <main className="room-page">
        <header className="topbar">
          <Link className="wordmark" to="/"><span>M</span> MONOPOLY</Link>
          <span className="room-code">КОД КОМНАТЫ <strong>{room.id}</strong></span>
        </header>
        <section className="room-lobby">
          <p className="eyebrow">ОЖИДАНИЕ ИГРОКОВ</p>
          <h1>Все на местах?</h1>
          <p className="muted">Поделитесь кодом комнаты, чтобы друзья могли присоединиться.</p>
          <div className="invite-code">{room.id}</div>
          <div className="player-roster">
            {room.players.map((player) => (
              <article className="roster-player" key={player.id}>
                <span className="player-avatar" style={{ backgroundColor: player.color }}>{player.name.slice(0, 1).toUpperCase()}</span>
                <span>{player.name}{player.id === room.hostId && <small>ХОСТ</small>}</span>
                {player.id === user?.id && <span className="you-badge">ВЫ</span>}
              </article>
            ))}
            {Array.from({ length: Math.max(0, 6 - room.players.length) }, (_, index) => (
              <article className="roster-player empty-slot" key={`empty-${index}`}><span className="player-avatar">＋</span><span>Ожидаем игрока</span></article>
            ))}
          </div>
          <button className="primary-button start-button" disabled={!isHost || room.players.length < 2 || !!pendingAction} onClick={() => sendAction(ACTIONS.START)}>
            {pendingAction === ACTIONS.START ? 'Запускаем…' : isHost ? 'Начать игру' : 'Ожидаем, пока хост начнёт'}
          </button>
          {isHost && room.players.length < 2 && <p className="hint">Нужно минимум два игрока, чтобы начать.</p>}
          {error && <p className="error-banner" role="alert">{error}</p>}
        </section>
      </main>
    );
  }

  const myTurn = game.currentPlayerId === game.you;
  const me = game.players[game.you];
  const currentPlayer = game.players[game.currentPlayerId];
  const currentAsset = game.assets.find((asset) => asset.id === me?.pos);
  const ownedAssets = game.assets.filter((asset) => asset.ownerId === game.you).sort(byColor);
  const debtOwedByMe = game.debt?.playerId === game.you;
  const canSell = myTurn && ['ROLL', 'ACTION', 'DEBT'].includes(game.phase) && !pendingAction;
  const winner = game.winnerId ? game.players[game.winnerId] : null;

  return (
    <main className="game-page">
      <CardModal players={game.players} />
      <AuctionModal game={game} sendAction={sendAction} pendingAction={pendingAction} />
      <header className="topbar game-topbar">
        <Link className="wordmark" to="/"><span>M</span> MONOPOLY</Link>
        <div className="game-top-meta">
          <span className="room-code">КОМНАТА <strong>{room.id}</strong></span>
          <span className={`connection-label ${connection}`}><i />{connection === 'connected' ? 'В сети' : 'Переподключение…'}</span>
        </div>
      </header>
      <div className="game-layout">
        <section className="board-column">
          <div className="game-heading">
            <div><p className="eyebrow">{phaseNames[game.phase] ?? game.phase}</p><h1>{winner ? `${winner.name} победил!` : currentPlayer ? `Ходит ${currentPlayer.name}` : 'Партия'}</h1></div>
            {game.dice && <div className="dice-pair" aria-label={`Выпало ${game.dice[0]} и ${game.dice[1]}`}><span>{game.dice[0]}</span><span>{game.dice[1]}</span></div>}
          </div>
          <Board players={game.players} assets={game.assets} />
          <div className="turn-banner">
            <span className="turn-indicator" style={{ backgroundColor: currentPlayer?.color }} />
            <span>{winner ? 'Спасибо за игру!' : myTurn ? 'Ваш ход' : `Ход игрока ${currentPlayer?.name ?? ''}`}</span>
            {game.extraRoll && <strong>Дубль — бросайте ещё раз</strong>}
          </div>
        </section>
        <aside className="game-sidebar">
          <section className="sidebar-card">
            <div className="sidebar-title"><h2>Игроки</h2><span>{room.players.length}/6</span></div>
            {Object.values(game.players).map((player) => (
              <article className={`game-player ${player.id === game.currentPlayerId ? 'active' : ''} ${player.bankrupt ? 'bankrupt' : ''}`} key={player.id}>
                <span className="player-avatar" style={{ backgroundColor: player.color }}>{player.name.slice(0, 1).toUpperCase()}</span>
                <div className="player-info"><strong>{player.name}{player.id === game.you && ' (вы)'}</strong><span>{player.bankrupt ? 'Банкрот' : player.inJail ? 'В тюрьме' : `Клетка ${player.pos}`}</span></div>
                <strong className="cash-value"><Money value={game.debt?.playerId === player.id ? player.cash - game.debt.amount : player.cash} /></strong>
              </article>
            ))}
          </section>
          <section className="sidebar-card action-panel">
            <div className="sidebar-title"><h2>Ваш ход</h2><span className="phase-chip">{phaseNames[game.phase]}</span></div>
            {me?.inJail && game.phase === 'ROLL' && myTurn && (
              <div className="button-stack jail-actions">
                <p>Вы в тюрьме. Заплатите штраф или используйте карту, чтобы выйти.</p>
                <button className="secondary-button" disabled={!!pendingAction || me.cash < 50} onClick={() => sendAction(ACTIONS.PAY_JAIL_FINE)}>Заплатить штраф ($50)</button>
                <button className="secondary-button" disabled={!!pendingAction || me.jailCards < 1} onClick={() => sendAction(ACTIONS.USE_JAIL_CARD)}>Использовать карту ({me.jailCards})</button>
              </div>
            )}
            <div className="button-stack">
              <button className="primary-button" disabled={!myTurn || game.phase !== 'ROLL' || !!pendingAction} onClick={() => sendAction(ACTIONS.ROLL_DICE)}>
                {pendingAction === ACTIONS.ROLL_DICE ? 'Бросаем…' : 'Бросить кубики'}
              </button>
              {game.phase === 'ACTION' && currentAsset && myTurn && (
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
                            {game.rules?.auction !== 'off' && <span className="muted">{me.cash < currentAsset.price ? 'Не хватает денег: можно только выставить на аукцион. ' : ''}Если завершить ход, не купив клетку, она уйдёт на аукцион.</span>}
                          </>
                        )
                  ) : <span className="muted">Владелец: {game.players[currentAsset.ownerId]?.name ?? 'другой игрок'}</span>}
                </div>
              )}
              {game.phase === 'DEBT' && (
                <div className="debt-notice" role="status">
                  <strong>{debtOwedByMe ? 'Нужно погасить долг' : 'Игрок выплачивает долг'}</strong>
                  <span>{game.debt?.amount ? `Сумма: $${game.debt.amount}` : 'Продайте актив или объявите банкротство.'}</span>
                  {debtOwedByMe && <button className="danger-button" disabled={!!pendingAction} onClick={() => sendAction(ACTIONS.DECLARE_BANKRUPTCY)}>Объявить банкротство</button>}
                </div>
              )}
              {game.phase === 'ACTION' && myTurn && <button className="secondary-button" disabled={!!pendingAction} onClick={() => sendAction(ACTIONS.END_TURN)}>Завершить ход</button>}
            </div>
          </section>
          <TradesPanel game={game} sendAction={sendAction} pendingAction={pendingAction} />
          <section className="sidebar-card">
            <div className="sidebar-title"><h2>Ваши активы</h2><span>{ownedAssets.length}</span></div>
            {ownedAssets.length ? (
              <ul className="asset-list">{ownedAssets.map((asset) => (
                <li key={asset.id}>
                  <span><i style={{ backgroundColor: `var(--property-${asset.color ?? 'neutral'})` }} />{asset.name}<BuildingMarks level={asset.buildings} /></span>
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
              ))}</ul>
            ) : <p className="muted small-copy">Пока у вас нет недвижимости.</p>}
          </section>
          <section className="sidebar-card event-card">
            <div className="sidebar-title"><h2>События</h2></div>
            {events.length ? <ul>{events.slice().reverse().map((event, index) => <li key={`${event.type}-${index}`}>{describeEvent(event, game.players, game.assets)}</li>)}</ul> : <p className="muted small-copy">События партии появятся здесь.</p>}
          </section>
          {error && <p className="error-banner" role="alert">{error}</p>}
        </aside>
      </div>
    </main>
  );
}
