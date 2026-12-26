import { useEffect, useState } from 'react';

function useMediaQuery(query: string): boolean {
  const get = () =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia(query).matches
      : false;
  const [matches, setMatches] = useState(get);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const mql = window.matchMedia(query);
    const on = () => setMatches(mql.matches);
    on();
    mql.addEventListener('change', on);
    return () => mql.removeEventListener('change', on);
  }, [query]);
  return matches;
}

/** PC / large-tablet layout (spec: wide layout from 1024px). */
export const WIDE_QUERY = '(min-width: 1024px)';
export const useIsWide = (): boolean => useMediaQuery(WIDE_QUERY);

/** Touch-first device: hand cards lift on the first tap and play on the second. */
export const useCoarsePointer = (): boolean => useMediaQuery('(pointer: coarse)');

/** Card width for the hand, stepped down on short screens so the table keeps
 *  its room (a phone browser with its bars open, a small laptop). */
export function useHandCardWidth(): number {
  const wide = useIsWide();
  const tall = useMediaQuery(wide ? '(min-height: 800px)' : '(min-height: 760px)');
  const mid = useMediaQuery(wide ? '(min-height: 680px)' : '(min-height: 640px)');
  return tall ? 96 : mid ? 84 : 72;
}

/** A phone with little height (browser bars open, or a small device). */
export const useShortScreen = (): boolean => useMediaQuery('(max-height: 720px)');

/** Size of an element, kept up to date. Zero before the first measurement (and
 *  in jsdom), so callers supply a fallback. */
export function useElementSize(el: HTMLElement | null): { w: number; h: number } {
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    if (!el) return;
    const read = () =>
      setSize((s) =>
        s.w === el.clientWidth && s.h === el.clientHeight
          ? s
          : { w: el.clientWidth, h: el.clientHeight },
      );
    read();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [el]);
  return size;
}
