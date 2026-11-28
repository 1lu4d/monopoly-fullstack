import { useParams, Link } from 'react-router-dom';
import { useGameSocket } from './useGameSocket.js';
import { useGameStore } from './gameStore.js';
import { GameScreen } from './GameScreen.jsx';
import { WaitingRoom } from './WaitingRoom.jsx';

// Connecting -> waiting room (before the game starts) -> the game.
export function GamePage() {
  const { roomId } = useParams();
  const socket = useGameSocket(roomId);
  const room = useGameStore((state) => state.room);
  const game = useGameStore((state) => state.game);
  const error = useGameStore((state) => state.error);
  const connection = useGameStore((state) => state.connection);
  const pendingAction = useGameStore((state) => state.pendingAction);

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

  if (!game) return <WaitingRoom room={room} connection={connection} {...socket} />;
  return <GameScreen room={room} game={game} connection={connection} error={error} pendingAction={pendingAction} sendAction={socket.sendAction} sendChat={socket.sendChat} />;
}
