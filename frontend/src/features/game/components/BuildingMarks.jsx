import { useEffect, useRef } from 'react';

// Little 3D (isometric) houses and a hotel. level: 1-4 houses, 5 hotel. On the board they stand on
// the colour band of the street; the size comes from --mark-h. A house that was just bought is
// dropped onto the tile (CSS: mark-drop); on the first render nothing moves.
function House({ drop }) {
  return (
    <svg className={`house-mark${drop ? ' is-drop' : ''}`} viewBox="0 0 12 13" aria-hidden="true">
      <path className="mark-outline" d="M6 .5 11 7.1V10.1L6 12.6 1 10.1V7.1Z" />
      <path className="h-wall-l" d="M1 7.1 6 9.6V12.6L1 10.1Z" />
      <path className="h-wall-r" d="M6 9.6 11 7.1V10.1L6 12.6Z" />
      <path className="h-roof-l" d="M6 .5 1 7.1 6 9.6Z" />
      <path className="h-roof-r" d="M6 .5 11 7.1 6 9.6Z" />
    </svg>
  );
}

function Hotel({ drop }) {
  return (
    <svg className={`hotel-mark${drop ? ' is-drop' : ''}`} viewBox="0 0 16 14" aria-hidden="true">
      <path className="mark-outline" d="M8 1 15 4.5V10L8 13.5 1 10V4.5Z" />
      <path className="t-wall-l" d="M1 4.5 8 8V13.5L1 10Z" />
      <path className="t-wall-r" d="M8 8 15 4.5V10L8 13.5Z" />
      <path className="t-top" d="M8 1 15 4.5 8 8 1 4.5Z" />
      <path className="t-win" d="M2.4 6.2 4.2 7.1V8.5L2.4 7.6ZM5.2 7.6 7 8.5V9.9L5.2 9ZM13.6 6.2 11.8 7.1V8.5L13.6 7.6ZM10.8 7.6 9 8.5V9.9L10.8 9Z" />
    </svg>
  );
}

export function BuildingMarks({ level }) {
  const shown = useRef(null); // the level that was on screen before this render (null: first render)
  const before = shown.current;
  useEffect(() => { shown.current = level; }, [level]);

  if (!level) return null;
  if (level >= 5) {
    return (
      <span className="building-marks" title="Отель">
        <Hotel drop={before !== null && before < 5} />
      </span>
    );
  }
  return (
    <span className="building-marks" title={`Домов: ${level}`}>
      {Array.from({ length: level }, (_, index) => <House drop={before !== null && level > before && index >= before} key={index} />)}
    </span>
  );
}
