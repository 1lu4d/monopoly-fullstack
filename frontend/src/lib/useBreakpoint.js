import { useEffect, useState } from 'react';

// Must match the media queries in styles.css (wide >= 1280px, medium >= 900px).
const WIDE = '(min-width: 1280px)';
const MEDIUM = '(min-width: 900px)';

const read = () => (window.matchMedia(WIDE).matches ? 'wide' : window.matchMedia(MEDIUM).matches ? 'medium' : 'narrow');

export function useBreakpoint() {
  const [mode, setMode] = useState(read);
  useEffect(() => {
    const queries = [window.matchMedia(WIDE), window.matchMedia(MEDIUM)];
    const update = () => setMode(read());
    queries.forEach((query) => query.addEventListener('change', update));
    return () => queries.forEach((query) => query.removeEventListener('change', update));
  }, []);
  return mode;
}
