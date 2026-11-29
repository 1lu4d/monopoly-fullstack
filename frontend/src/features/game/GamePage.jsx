import { useParams, Link } from 'react-router-dom';
import { useGameSocket } from './useGameSocket.js';
import { useGameStore } from './gameStore.js';
import { GameScreen } from './GameScreen.jsx';
import { WaitingRoom } from './WaitingRoom.jsx';
import { SeatGate } from './SeatGate.jsx';
import { useAuthStore } from '../auth/authStore.js';

// Connecting -> waiting room (before the game starts) -> the game.
export function GamePage() {
  const { roomId } = useParams();
  const socket = useGameSocket(roomId);
  const room = useGameStore((state) => state.room);
  const game = useGameStore((state) => state.game);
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

  // Not sitting at the table? Choose first: join (a free seat) or watch.
  return (
    <SeatGate room={room} userId={user?.id} started={!!game} takeSeat={socket.takeSeat}>
      {game
        ? <GameScreen room={room} game={game} connection={connection} error={error} pendingAction={pendingAction} sendAction={socket.sendAction} sendChat={socket.sendChat} takeSeat={socket.takeSeat} />
        : <WaitingRoom room={room} connection={connection} {...socket} />}
    </SeatGate>
  );
}
