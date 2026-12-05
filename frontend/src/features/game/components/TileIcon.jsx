// Small line icons of the board tiles (they take the colour from CSS: currentColor).
const PATHS = {
  start: <path d="M4 12h15M13.5 6l6 6-6 6" />,
  chance: <><rect x="5" y="3" width="14" height="18" rx="2.5" /><path d="M9.6 9.2a2.5 2.5 0 1 1 3.7 2.2c-.9.5-1.3 1.1-1.3 2" /><circle cx="12" cy="16.6" r=".5" /></>,
  chest: <><path d="M4 10V7.5A3.5 3.5 0 0 1 7.5 4h9A3.5 3.5 0 0 1 20 7.5V10" /><rect x="3" y="10" width="18" height="10" rx="1.5" /><path d="M3 14h18M12 12.5v3" /></>,
  incometax: <><circle cx="12" cy="12" r="8.5" /><path d="M14.6 9.4c-.4-.9-1.4-1.4-2.6-1.4-1.5 0-2.6.8-2.6 1.9 0 2.5 5.2 1.3 5.2 3.8 0 1.1-1.1 1.9-2.6 1.9-1.3 0-2.3-.5-2.7-1.5M12 6.2V8M12 16v1.8" /></>,
  jail: <><rect x="4" y="4" width="16" height="16" rx="2" /><path d="M8.5 4v16M12 4v16M15.5 4v16" /></>,
  parking: <><rect x="4" y="4" width="16" height="16" rx="3.5" /><path d="M10 17V7.5h3.2a3.2 3.2 0 0 1 0 6.4H10" /></>,
  gotojail: <><path d="M4 4v16M8 4v16" /><path d="M12 12h8.5M17 7.5l4 4.5-4 4.5" /></>,
  plane: <path d="M12 2.5c.9 0 1.5.8 1.5 1.8V9l7 4.2v2L13.5 13v4.2l2 1.5v1.8L12 19.5l-3.5 1v-1.8l2-1.5V13l-7 2.2v-2l7-4.2V4.3c0-1 .6-1.8 1.5-1.8z" />,
  electric: <path d="M13 2.5 5.5 13.5h5.8l-1 8L18.5 10.5h-5.8z" />,
  water: <path d="M12 3c3.5 4.2 6 7.2 6 10.3a6 6 0 0 1-12 0C6 10.2 8.5 7.2 12 3z" />,
};
PATHS['100tax'] = PATHS.incometax;

export function TileIcon({ kind }) {
  if (!PATHS[kind]) return null;
  return (
    <svg className={`tile-icon icon-${kind}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {PATHS[kind]}
    </svg>
  );
}
