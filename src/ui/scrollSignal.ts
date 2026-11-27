/**
 * Which way the visible tab page is scrolling, for the floating Lumi button: it steps aside while
 * the user reads down a page and comes back as soon as they scroll up. Screens with `fab` report
 * here (src/ui/Screen.tsx); the button listens (src/screens/lumi/LumiFab.tsx).
 */
export type ScrollDirection = 'up' | 'down';

const listeners = new Set<(dir: ScrollDirection) => void>();

export function reportScrollDirection(dir: ScrollDirection) {
  listeners.forEach((l) => l(dir));
}

export function onScrollDirection(listener: (dir: ScrollDirection) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Scrolls smaller than this are ignored, so a finger resting on the page does not flicker the button. */
export const SCROLL_STEP = 12;
/** Near the top of a page the button always shows. */
export const SCROLL_TOP = 48;

/** The direction for a scroll from [prev] to [y], or null when the move is too small to count. */
export function scrollDirection(prev: number, y: number): ScrollDirection | null {
  if (y <= SCROLL_TOP) return 'up';
  const dy = y - prev;
  if (Math.abs(dy) < SCROLL_STEP) return null;
  return dy > 0 ? 'down' : 'up';
}
