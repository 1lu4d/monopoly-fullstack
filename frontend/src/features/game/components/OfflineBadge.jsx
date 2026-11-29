import { useCountdown } from '../../../lib/useCountdown.js';

const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

// Red "no connection" icon + the time left to come back. Everybody sees it.
export function OfflineBadge({ deadline, serverTime }) {
  const seconds = useCountdown(deadline, serverTime);
  return (
    <span className="offline-badge" role="status" title="Нет соединения. Если игрок не вернётся вовремя, его исключат из игры">
      <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
        <path fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" d="M2 8.8a15 15 0 0 1 4.2-2.6M22 8.8a15 15 0 0 0-8-3.7M5 12.6a10 10 0 0 1 3.1-1.9M19 12.6a10 10 0 0 0-3.6-2.1M8.5 16.4a5 5 0 0 1 2.2-1.2M15.5 16.4a5 5 0 0 0-1.3-1M3 3l18 18" />
        <circle cx="12" cy="19.5" r="1.4" fill="currentColor" />
      </svg>
      <b>{clock(seconds ?? 0)}</b>
    </span>
  );
}
