import { Link } from 'react-router-dom';
import { ACTIONS } from '@monopoly/shared';
import { useAuthStore } from '../auth/authStore.js';
import { useGameStore } from './gameStore.js';
import { ChatDock } from './components/Chat.jsx';
import { SettingsPanel } from './components/SettingsPanel.jsx';
import { text } from '../../lib/i18n.js';

// The page before the game: chat on the left, the players in the middle, the room settings
// on the right (only the host can change them, everyone sees them).
export function WaitingRoom({ room, connection, sendAction, sendChat, updateSettings, kickPlayer, leaveRoom }) {
  const user = useAuthStore((state) => state.user);
  const error = useGameStore((state) => state.error);
  const pendingAction = useGameStore((state) => state.pendingAction);
  const isHost = room.hostId === user?.id;
  const maxPlayers = room.settings.maxPlayers;
  const enough = room.players.length >= 2;

  return (
    <main className="room-page">
      <header className="topbar">
        <Link className="wordmark" to="/" onClick={(event) => { event.preventDefault(); leaveRoom(); }}><span>M</span> MONOPOLY</Link>
        <div className="game-top-meta">
          <span className="room-code">КОД КОМНАТЫ <strong>{room.id}</strong></span>
          <span className={`connection-label ${connection}`}><i />{connection === 'connected' ? 'В сети' : 'Переподключение…'}</span>
        </div>
      </header>
      <div className="shell room-shell">
        <ChatDock roomId={room.id} sendChat={sendChat} />
        <section className="room-card">
          <p className="eyebrow">ОЖИДАНИЕ ИГРОКОВ</p>
          <h1>Все на местах?</h1>
          <p className="muted">Отправьте друзьям ссылку-приглашение из чата, чтобы они присоединились.</p>
          <div className="player-roster">
            {room.players.map((player) => (
              <article className="roster-player" key={player.id}>
                <span className="player-avatar" style={{ backgroundColor: player.color }}>{player.name.slice(0, 1).toUpperCase()}</span>
                <span>{player.name}{player.id === room.hostId && <small>ХОСТ</small>}</span>
                {player.id === user?.id && <span className="you-badge">ВЫ</span>}
                {isHost && player.id !== user?.id && (
                  <button type="button" className="kick-button" title="Исключить из комнаты" aria-label={`Исключить ${player.name}`} onClick={() => kickPlayer(player.id)}>Исключить</button>
                )}
              </article>
            ))}
            {Array.from({ length: Math.max(0, maxPlayers - room.players.length) }, (_, index) => (
              <article className="roster-player empty-slot" key={`empty-${index}`}><span className="player-avatar">＋</span><span>Ожидаем игрока</span></article>
            ))}
          </div>
          <button className="primary-button start-button" disabled={!isHost || !enough || !!pendingAction} onClick={() => sendAction(ACTIONS.START)}>
            {pendingAction === ACTIONS.START ? 'Запускаем…' : isHost ? 'Начать игру' : 'Ожидаем, пока хост начнёт'}
          </button>
          {isHost && !enough && <p className="hint">Нужно минимум два игрока, чтобы начать.</p>}
          {error && <p className="error-banner" role="alert">{error}</p>}
          <button type="button" className="text-button leave-button" onClick={leaveRoom}>Покинуть комнату</button>
        </section>
        <aside className="side-column">
          <section className="sidebar-card settings-card">
            <div className="sidebar-title"><h2>{text('settings.title')}</h2></div>
            <SettingsPanel settings={room.settings} editable={isHost} onChange={updateSettings} />
          </section>
        </aside>
      </div>
    </main>
  );
}
