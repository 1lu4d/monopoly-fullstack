import { useEffect, useRef, useState } from 'react';

export const formatMoney = (value) => `${value < 0 ? '-' : ''}$${Math.abs(value)}`;

// A balance that turns red when negative and shows a short floating "+$50" / "-$100"
// every time the amount changes.
export function Money({ value }) {
  const previous = useRef(value);
  const nextKey = useRef(0);
  const timers = useRef(new Set());
  const [pops, setPops] = useState([]);

  useEffect(() => {
    const diff = value - previous.current;
    previous.current = value;
    if (diff === 0) return;
    const key = nextKey.current++;
    setPops((list) => [...list, { key, diff }]);
    const timer = setTimeout(() => {
      timers.current.delete(timer);
      setPops((list) => list.filter((pop) => pop.key !== key));
    }, 1700);
    timers.current.add(timer);
  }, [value]);

  useEffect(() => {
    const active = timers.current;
    return () => active.forEach(clearTimeout);
  }, []);

  return (
    <span className={`money ${value < 0 ? 'is-negative' : ''}`}>
      {formatMoney(value)}
      {pops.map((pop) => (
        <span key={pop.key} className={`money-pop ${pop.diff > 0 ? 'is-gain' : 'is-loss'}`} aria-hidden="true">
          {pop.diff > 0 ? '+' : '-'}${Math.abs(pop.diff)}
        </span>
      ))}
    </span>
  );
}
