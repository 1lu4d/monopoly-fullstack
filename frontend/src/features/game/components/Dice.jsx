import { useEffect, useRef, useState } from 'react';

// Pip positions on a 3x3 grid (0..8) for every face.
const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const ROLL_MS = 850;
const randomFace = () => 1 + Math.floor(Math.random() * 6);

function Die({ value, rolling }) {
  return (
    <div className={`die ${rolling ? 'is-rolling' : ''} ${value ? '' : 'is-blank'}`} aria-hidden="true">
      {Array.from({ length: 9 }, (_, index) => (
        <span key={index} className={`pip ${value && PIPS[value].includes(index) ? 'on' : ''}`} />
      ))}
    </div>
  );
}

// Two dice with real pips. Every new roll (rollKey grows) tumbles through random faces for a
// moment, then settles on the values the server rolled.
export function Dice({ dice, rollKey }) {
  const firstKey = useRef(rollKey);
  const [rolling, setRolling] = useState(false);
  const [shown, setShown] = useState([1, 1]);

  useEffect(() => {
    if (rollKey === firstKey.current) return undefined; // no animation for the state we joined with
    setRolling(true);
    const tick = setInterval(() => setShown([randomFace(), randomFace()]), 90);
    const stop = setTimeout(() => { clearInterval(tick); setRolling(false); }, ROLL_MS);
    return () => { clearInterval(tick); clearTimeout(stop); };
  }, [rollKey]);

  const values = rolling ? shown : (dice ?? [null, null]);
  return (
    <div className="dice" role="img" aria-label={dice ? `Выпало ${dice[0]} и ${dice[1]}` : 'Кубики'}>
      <Die value={values[0]} rolling={rolling} />
      <Die value={values[1]} rolling={rolling} />
    </div>
  );
}
