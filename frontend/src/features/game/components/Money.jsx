import { useEffect, useRef, useState } from 'react';

export const formatMoney = (value) => `${value < 0 ? '-' : ''}$${Math.abs(value)}`;

const POP_MS = 1500;

// A balance that turns red when negative. Every change shows a "+$50" / "-$100" that fades in
// and out LEFT of the number. Several changes stack: the newest on top, the oldest next to the
// number; when the oldest fades out the ones above move down into its place.
export function Money({ value }) {
  const previous = useRef(value);
  const nextKey = useRef(0);
  const timers = useRef(new Set());
  const [pops, setPops] = useState([]); // newest first

  useEffect(() => {
    const diff = value - previous.current;
    previous.current = value;
    if (diff === 0) return;
    const key = nextKey.current++;
    setPops((list) => [{ key, diff }, ...list]);
    const timer = setTimeout(() => {
      timers.current.delete(timer);
      setPops((list) => list.filter((pop) => pop.key !== key));
    }, POP_MS);
    timers.current.add(timer);
  }, [value]);

  useEffect(() => {
    const active = timers.current;
    return () => active.forEach(clearTimeout);
  }, []);

  return (
    <span className={`money ${value < 0 ? 'is-negative' : ''}`}>
      <span className="money-pops" aria-hidden="true">
        {pops.map((pop) => (
          <span key={pop.key} className={`money-pop ${pop.diff > 0 ? 'is-gain' : 'is-loss'}`}>
            {pop.diff > 0 ? '+' : '-'}${Math.abs(pop.diff)}
          </span>
        ))}
      </span>
      {formatMoney(value)}
    </span>
  );
}
