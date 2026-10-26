import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { createRoom } from './lobbyApi.js';

export function LobbyPage() {
  const [code, setCode] = useState('');
  const navigate = useNavigate();

  return (
    <div>
      <button onClick={async () => navigate(`/room/${(await createRoom()).id}`)}>Create room</button>
      <input placeholder="Room code" value={code} onChange={(e) => setCode(e.target.value)} />
      <button disabled={!code} onClick={() => navigate(`/room/${code}`)}>Join</button>
    </div>
  );
}
