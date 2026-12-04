const QUERY = '(prefers-reduced-motion: reduce)';

function query(win: Window | undefined): MediaQueryList | undefined {
  return typeof win?.matchMedia === 'function' ? win.matchMedia(QUERY) : undefined;
}

export function isReducedMotion(win: Window | undefined = globalThis.window): boolean {
  return query(win)?.matches ?? false;
}

/** Call `onChange` now and whenever the preference changes. Returns an unsubscribe function. */
export function watchReducedMotion(
  onChange: (reduced: boolean) => void,
  win: Window | undefined = globalThis.window,
): () => void {
  const mql = query(win);
  onChange(mql?.matches ?? false);
  if (!mql) return () => {};
  const listener = (event: MediaQueryListEvent): void => onChange(event.matches);
  mql.addEventListener('change', listener);
  return () => mql.removeEventListener('change', listener);
}