import { useEffect, useRef, useState } from 'react';
import { seatInfo } from './seats.js';

// Shown at the top of the page to someone who is not sitting at the table.
export function SpectatorNotice({ room, userId, takeSeat }) {
  const { seated, eliminated, canTakeSeat } = seatInfo(room, userId);
  if (seated) return null;
  return (
    <span className="spectator-notice">
      <span className="spectator-pill">{eliminated ? 'Вы вышли из игры: можно только наблюдать' : 'Вы наблюдаете'}</span>
      {canTakeSeat && <button type="button" className="secondary-button" onClick={takeSeat}>Войти в игру</button>}
    </span>
  );
}

function SeatOverlay({ room, started, seatsFree, takeSeat, onWatch }) {
  return (
    <div className="seat-overlay" role="dialog" aria-modal="true">
      <section className="seat-card">
        <p className="eyebrow">КОМНАТА {room.id}</p>
        {seatsFree ? (
          <>
            <h2>{started ? 'Игра уже идёт' : 'Есть свободное место'}</h2>
            <p className="muted">Свободных мест: {room.settings.maxPlayers - room.players.length}. Вы начнёте со стартовыми деньгами и без недвижимости, а ходить будете последним.</p>
            <button type="button" className="primary-button" onClick={takeSeat}>Войти в игру</button>
            <button type="button" className="text-button" onClick={onWatch}>Только наблюдать</button>
          </>
        ) : (
          <>
            <h2>Игра заполнена</h2>
            <p className="muted">Все места заняты ({room.players.length}/{room.settings.maxPlayers}). Вы можете наблюдать за {started ? 'игрой' : 'комнатой'}, а когда освободится место, войти в неё.</p>
            <button type="button" className="primary-button" onClick={onWatch}>Наблюдать</button>
          </>
        )}
      </section>
    </div>
  );
}

// Decides what a newcomer sees:
//  - sitting at the table: the page as it is;
//  - not sitting, not yet decided: the page blurred with a card on top: "Join the game" (only
//    when a seat is free) or "Game is full" + "Watch";
//  - watching (they pressed Watch, or they already played and left): the page, read only.
// Before the game starts a free seat is taken without asking.
export function SeatGate({ room, userId, started, takeSeat, children }) {
  const [watching, setWatching] = useState(false);
  const { seated, eliminated, seatsFree } = seatInfo(room, userId);
  const choosing = !seated && !eliminated && !watching;
  const joinAtOnce = choosing && !started && seatsFree;

  const asked = useRef(false);
  const latestTakeSeat = useRef(takeSeat);
  latestTakeSeat.current = takeSeat;
  useEffect(() => {
    if (joinAtOnce && !asked.current) {
      asked.current = true;
      latestTakeSeat.current();
    }
  }, [joinAtOnce]);

  if (!choosing || joinAtOnce) return children;
  return (
    <>
      <div className="is-blurred" aria-hidden="true">{children}</div>
      <SeatOverlay room={room} started={started} seatsFree={seatsFree} takeSeat={takeSeat} onWatch={() => setWatching(true)} />
    </>
  );
}
