import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from './authStore.js';
import * as api from './authApi.js';

export function LoginPage() {
  const [nickname, setNickname] = useState('');
  const [creds, setCreds] = useState({ username: '', password: '' });
  const [error, setError] = useState('');
  const setSession = useAuthStore((s) => s.setSession);
  const navigate = useNavigate();

  const run = (call) => async () => {
    try {
      setSession(await call());
      navigate('/');
    } catch (e) {
      setError(e.code ?? 'ERROR');
    }
  };

  return (
    <div>
      <input placeholder="Nickname" value={nickname} onChange={(e) => setNickname(e.target.value)} />
      <button onClick={run(() => api.loginAsGuest(nickname))}>Play as guest</button>

      <input placeholder="Username" onChange={(e) => setCreds({ ...creds, username: e.target.value })} />
      <input type="password" placeholder="Password" onChange={(e) => setCreds({ ...creds, password: e.target.value })} />
      <button onClick={run(() => api.login(creds))}>Log in</button>
      <button onClick={run(() => api.register(creds))}>Register</button>
      {error && <p>{error}</p>}
    </div>
  );
}
