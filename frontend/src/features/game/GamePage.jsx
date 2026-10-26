import { useParams } from 'react-router-dom';
import { ACTIONS } from '@monopoly/shared';
import { useGameSocket } from './useGameSocket.js';
import { useGameStore } from './gameStore.js';
import { Board } from './components/Board.jsx';

export function GamePage() {
  const { roomId } = useParams();
  const { sendAction } = useGameSocket(roomId);
  const { room, game } = useGameStore();

  if (!game) {
    return (
      <div>
        <h2>Room {roomId}</h2>
        <ul>{room?.players.map((p) => <li key={p.id}>{p.name} ({p.color})</li>)}</ul>
        <button onClick={() => sendAction(ACTIONS.START)}>Start game</button>
      </div>
    );
  }

  // Disabled buttons are UX only; the server validates every action anyway.
  const myTurn = game.currentPlayerId === game.you;
  const currentPlayer = game.players[game.you];
  const currentAsset = game.assets.find((asset) => asset.id === currentPlayer.pos);
  const ownedAssets = game.assets.filter((asset) => asset.ownerId === game.you);
  const canAct = myTurn && game.phase === 'ACTION';

  return (
    <div>
      <Board players={game.players} />
      <button disabled={!myTurn || game.phase !== 'ROLL'} onClick={() => sendAction(ACTIONS.ROLL_DICE)}>Roll dice</button>
      {currentAsset && (
        <section>
          <h3>Landed on {currentAsset.name}</h3>
          <p>Price: ${currentAsset.price}</p>
          {currentAsset.ownerId === null ? (
            <button
              disabled={!canAct || currentPlayer.cash < currentAsset.price}
              onClick={() => sendAction(ACTIONS.BUY_ASSET, { tileId: currentAsset.id })}
            >
              Buy
            </button>
          ) : (
            <p>Owned by {game.players[currentAsset.ownerId]?.name ?? 'another player'}</p>
          )}
        </section>
      )}
      {ownedAssets.length > 0 && (
        <section>
          <h3>Your assets</h3>
          <ul>
            {ownedAssets.map((asset) => (
              <li key={asset.id}>
                {asset.name} - bank pays ${Math.floor(asset.price / 2)}{' '}
                <button
                  disabled={!canAct}
                  onClick={() => sendAction(ACTIONS.SELL_ASSET, { tileId: asset.id })}
                >
                  Sell to bank
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      <button disabled={!myTurn || game.phase !== 'ACTION'} onClick={() => sendAction(ACTIONS.END_TURN)}>End turn</button>
    </div>
  );
}
