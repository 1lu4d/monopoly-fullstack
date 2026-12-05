import { useEffect, useRef, useState } from 'react';

// How long a throw lasts (CSS: --roll-ms). The tokens wait for it before they move (Board.jsx).
export const ROLL_MS = 1250;

// Opposite faces add up to 7. To show a value, the cube is turned by [rotateX, rotateY] degrees.
const FACE_ANGLES = { 1: [0, 0], 2: [-90, 0], 3: [0, -90], 4: [0, 90], 5: [90, 0], 6: [0, 180] };
const FACES = [1, 2, 3, 4, 5, 6];
// Which of the 9 cells of a face carry a pip (0 1 2 / 3 4 5 / 6 7 8).
const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
const extraTurns = () => 2 + Math.floor(Math.random() * 3);

// Two real 3D cubes. On a new roll (rollKey grows) every cube is thrown up, spins in the air
// and lands on the rolled face. dice: [a, b] or null before the first roll.
export function Dice({ dice, rollKey }) {
  const [rolling, setRolling] = useState(false);
  const [turns, setTurns] = useState([[0, 0], [0, 0]]); // full turns added so far: the cube only ever spins forward
  const lastKey = useRef(rollKey);

  useEffect(() => {
    if (lastKey.current === rollKey) return undefined;
    lastKey.current = rollKey;
    setTurns((previous) => previous.map(([x, y]) => [x + extraTurns(), y + extraTurns()]));
    setRolling(true);
    const timer = setTimeout(() => setRolling(false), ROLL_MS);
    return () => clearTimeout(timer);
  }, [rollKey]);

  const values = dice ?? [null, null];
  return (
    <div className="dice">
      {values.map((value, index) => {
        const [baseX, baseY] = FACE_ANGLES[value] ?? [0, 0];
        return (
          <div
            className={`die${rolling ? ' is-rolling' : ''}${value == null ? ' is-blank' : ''}`}
            data-value={value ?? ''}
            style={{ '--rx': `${baseX + 360 * turns[index][0]}deg`, '--ry': `${baseY + 360 * turns[index][1]}deg` }}
            key={index}
          >
            <span className="die-shadow" />
            <span className="die-throw">
              <span className="die-cube">
                {FACES.map((face) => (
                  <span className="die-face" data-face={face} key={face}>
                    {Array.from({ length: 9 }, (_, cell) => <i className={value != null && PIPS[face].includes(cell) ? 'pip on' : 'pip'} key={cell} />)}
                  </span>
                ))}
              </span>
            </span>
          </div>
        );
      })}
    </div>
  );
}
