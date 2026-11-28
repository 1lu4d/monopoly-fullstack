import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../auth/authStore.js';
import { createRoom, getRoom } from './lobbyApi.js';
import { getUserMessage } from '../../lib/userMessage.js';

export function LobbyPage() {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState('');
  const navigate = useNavigate();
  const notice = useLocation().state?.notice; // e.g. KICKED: you were removed from a room
  const [error, setError] = useState(() => (notice ? getUserMessage({ code: notice }) : ''));
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);

  const makeRoom = async () => {
    setBusy('create');
    setError('');
    try {
      const room = await createRoom();
      navigate(`/room/${room.id}`);
    } catch (cause) {
      if (cause.code === 'UNAUTHORIZED') {
        logout();
        navigate('/login', { replace: true, state: { message: 'Срок действия сессии истёк. Войдите снова.' } });
        return;
      }
      setError(getUserMessage(cause));
      setBusy('');
    }
  };

  const joinRoom = async (event) => {
    event.preventDefault();
    setBusy('join');
    setError('');
    try {
      await getRoom(code);
      navigate(`/room/${code}`);
    } catch (cause) {
      if (cause.code === 'UNAUTHORIZED') {
        logout();
        navigate('/login', { replace: true, state: { message: 'Срок действия сессии истёк. Войдите снова.' } });
        return;
      }
      setError(getUserMessage(cause));
      setBusy('');
    }
  };

  return (
    <main className="lobby-page">
      <header className="topbar">
        <a className="wordmark" href="/" aria-label="Monopoly — главная"><span>M</span> MONOPOLY</a>
        <div className="account-chip"><span className="avatar">{user?.name?.[0]?.toUpperCase() ?? '?'}</span><span>{user?.name}</span><button className="text-button" onClick={logout}>Выйти</button></div>
      </header>
      <section className="lobby-hero">
        <p className="eyebrow">ОНЛАЙН-ПАРТИИ · 2–6 ИГРОКОВ</p>
        <h1>Время покупать<br /><span>по-крупному.</span></h1>
        <p className="muted">Создайте свою комнату или присоединитесь к друзьям по коду.</p>
      </section>
      <section className="lobby-actions">
        <article className="action-card create-card">
          <div className="action-icon">＋</div><p className="eyebrow">НОВАЯ ПАРТИЯ</p>
          <h2>Соберите игроков</h2>
          <p className="muted">Создайте комнату и поделитесь кодом с друзьями.</p>
          <button className="primary-button" disabled={!!busy} onClick={makeRoom}>{busy === 'create' ? 'Создаём комнату…' : 'Создать комнату'} <span aria-hidden="true">→</span></button>
        </article>
        <article className="action-card join-card">
          <div className="action-icon">⌘</div><p className="eyebrow">ЕСТЬ КОД?</p>
          <h2>Присоединяйтесь</h2>
          <p className="muted">Введите код комнаты, чтобы присоединиться к игре.</p>
          <form className="join-form" onSubmit={joinRoom}>
            <label className="visually-hidden" htmlFor="room-code">Код комнаты</label>
            <input id="room-code" autoComplete="off" maxLength={8} placeholder="Например, a1b2c3d4" value={code} onChange={(event) => setCode(event.target.value.replace(/[^a-f\d]/gi, '').slice(0, 8).toLowerCase())} />
            <button className="secondary-button" disabled={!code || !!busy}>{busy === 'join' ? 'Поиск…' : 'Войти'}</button>
          </form>
        </article>
      </section>
      {error && <p className="error-banner lobby-error" role="alert">{error}</p>}
      <footer className="lobby-footer"><span>Покупайте улицы. Стройте империю.</span><span>Максимум игроков в комнате: 6</span></footer>
    </main>
  );
}
