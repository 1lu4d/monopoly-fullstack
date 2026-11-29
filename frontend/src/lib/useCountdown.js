import { useEffect, useMemo, useState } from 'react';

// Seconds left until `deadline` (a time on the SERVER's clock), or null when there is none.
// serverTime = the server's clock when the data arrived; it is used to correct our own clock.
export function useCountdown(deadline, serverTime) {
  const offset = useMemo(() => serverTime - Date.now(), [serverTime]);
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!deadline) return undefined;
    const timer = setInterval(() => setTick((value) => value + 1), 250);
    return () => clearInterval(timer);
  }, [deadline]);
  return deadline ? Math.max(0, Math.ceil((deadline - (Date.now() + offset)) / 1000)) : null;
}
