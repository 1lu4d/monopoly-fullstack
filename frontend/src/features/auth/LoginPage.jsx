import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuthStore } from "./authStore.js";
import * as api from "./authApi.js";
import { getUserMessage } from "../../lib/userMessage.js";

export function LoginPage() {
  const [mode, setMode] = useState("guest");
  const [creds, setCreds] = useState({ username: "", password: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const setSession = useAuthStore((s) => s.setSession);
  const navigate = useNavigate();
  const location = useLocation();

  const run = async (call) => {
    setError("");
    setBusy(true);
    try {
      setSession(await call());
      navigate("/", { replace: true });
    } catch (e) {
      setError(getUserMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="auth-page">
      <section className="auth-card">
        <div className="brand-mark" aria-hidden="true">
          M
        </div>
        <p className="eyebrow">MONOPOLY ONLINE</p>
        <h1>Ваша следующая большая сделка начинается здесь.</h1>
        <p className="muted">
          Создайте комнату, пригласите друзей и поборитесь за улицы.
        </p>
        <div
          className="segmented-control"
          role="tablist"
          aria-label="Способ входа"
        >
          <button
            className={mode === "guest" ? "selected" : ""}
            onClick={() => {
              setMode("guest");
              setError("");
            }}
          >
            Гость
          </button>
          <button
            className={mode === "login" ? "selected" : ""}
            onClick={() => {
              setMode("login");
              setError("");
            }}
          >
            Войти
          </button>
          <button
            className={mode === "register" ? "selected" : ""}
            onClick={() => {
              setMode("register");
              setError("");
            }}
          >
            Регистрация
          </button>
        </div>
        {mode === "guest" ? (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void run(() => api.loginAsGuest());
            }}
          >
            <button className="primary-button full-width" disabled={busy}>
              {busy ? "Подключаемся…" : "Играть как гость"}
            </button>
          </form>
        ) : (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void run(() =>
                mode === "register" ? api.register(creds) : api.login(creds),
              );
            }}
          >
            <label htmlFor="username">Имя пользователя</label>
            <input
              id="username"
              autoComplete="username"
              autoCapitalize="none"
              minLength={3}
              maxLength={20}
              required
              value={creds.username}
              onChange={(event) =>
                setCreds({ ...creds, username: event.target.value })
              }
            />
            <p className="field-hint">От 3 до 20 символов.</p>
            <label htmlFor="password">Пароль</label>
            <input
              id="password"
              type="password"
              autoComplete={
                mode === "register" ? "new-password" : "current-password"
              }
              minLength={8}
              maxLength={72}
              required
              value={creds.password}
              onChange={(event) =>
                setCreds({ ...creds, password: event.target.value })
              }
            />
            {mode === "register"}
            <button className="primary-button full-width" disabled={busy}>
              {busy
                ? "Подождите…"
                : mode === "register"
                  ? "Создать аккаунт"
                  : "Войти в игру"}
            </button>
          </form>
        )}
        {(error || location.state?.message) && (
          <p className="error-banner" role="alert">
            {error || location.state.message}
          </p>
        )}
      </section>
      <aside className="auth-art" aria-hidden="true">
        <span className="floating-token token-one">♟</span>
        <span className="floating-token token-two">✦</span>
        <div className="art-card">
          <span>ВАША ИМПЕРИЯ</span>
          <strong>
            Начинается
            <br />с первого хода
          </strong>
          <div className="art-board">
            <i />
            <i />
            <i />
            <i />
            <i />
            <i />
          </div>
        </div>
      </aside>
    </main>
  );
}
