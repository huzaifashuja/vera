import type { HiddenItem } from '../../engine';

/**
 * Find Lumi geometry, as pure functions: fitting the 100 x 150 scene into the measured space,
 * converting taps to scene units, hit testing, the dune curves and the hint regions.
 */

export const SCENE_W = 100;
export const SCENE_H = 150;
/** Items are drawn at this share of their art size (a box about 14 units across): small, but easy to see. */
export const ART = 0.75;
/** Drawn item radius in scene units at scale 1. */
export const ITEM_R = 7 * ART;
/** Every hit area is at least this radius on screen: a 48dp circle. */
export const MIN_HIT_R = 24;

export type Fit = {
  /** Screen points per scene unit. */
  s: number;
  /** Size and top-left of the scene inside the measured box. */
  width: number;
  height: number;
  x: number;
  y: number;
};

/** The largest scene that fits the box without stretching, centred. */
export function fitScene(boxW: number, boxH: number): Fit {
  const s = Math.max(0, Math.min(boxW / SCENE_W, boxH / SCENE_H));
  const width = SCENE_W * s;
  const height = SCENE_H * s;
  return { s, width, height, x: (boxW - width) / 2, y: (boxH - height) / 2 };
}

export const toScreen = (fit: Fit, p: { x: number; y: number }) => ({ x: fit.x + p.x * fit.s, y: fit.y + p.y * fit.s });

export const toScene = (fit: Fit, p: { x: number; y: number }) =>
  fit.s > 0 ? { x: (p.x - fit.x) / fit.s, y: (p.y - fit.y) / fit.s } : { x: 0, y: 0 };

/** Hit radius on screen for an item: its drawn size plus a margin, never under 24 points. */
export const hitRadius = (fit: Fit, item: Pick<HiddenItem, 'scale'>) => Math.max(MIN_HIT_R, ITEM_R * item.scale * fit.s + 8);

/**
 * The item a tap (in box points) lands on: the nearest one not yet found whose hit circle holds
 * the tap. Null for a miss.
 */
export function hitTest(items: readonly HiddenItem[], found: ReadonlySet<string>, fit: Fit, tap: { x: number; y: number }): HiddenItem | null {
  let best: HiddenItem | null = null;
  let bestD = Infinity;
  for (const item of items) {
    if (found.has(item.id)) continue;
    const p = toScreen(fit, item);
    const d = Math.hypot(p.x - tap.x, p.y - tap.y);
    if (d <= hitRadius(fit, item) && d < bestD) {
      best = item;
      bestD = d;
    }
  }
  return best;
}

// ---------- scenery ----------

/** Height of a dune profile (values 0..1 spread evenly across the width) at scene x, smoothed. */
export function profileAt(profile: readonly number[], x: number): number {
  if (!profile.length) return 0;
  if (profile.length === 1) return profile[0];
  const t = (Math.max(0, Math.min(SCENE_W, x)) / SCENE_W) * (profile.length - 1);
  const i = Math.min(profile.length - 2, Math.floor(t));
  const f = t - i;
  const k = (1 - Math.cos(f * Math.PI)) / 2;
  return profile[i] * (1 - k) + profile[i + 1] * k;
}

/** The ridge y at x for a dune whose base line is `base` and whose tallest point rises `amp`. */
export const ridgeY = (profile: readonly number[], x: number, base: number, amp: number) => base - profileAt(profile, x) * amp;

const r1 = (n: number) => Math.round(n * 10) / 10;

/** A closed SVG path for a dune: the ridge across the width, then down to the scene bottom. */
export function dunePath(profile: readonly number[], base: number, amp: number, steps = 40): string {
  const pts: string[] = [];
  for (let k = 0; k <= steps; k++) {
    const x = (k / steps) * SCENE_W;
    pts.push(`${k ? 'L' : 'M'}${r1(x)} ${r1(ridgeY(profile, x, base, amp))}`);
  }
  return `${pts.join(' ')} L${SCENE_W} ${SCENE_H} L0 ${SCENE_H} Z`;
}

/** An open path along a dune's ridge, shifted down by `dy` (for the fine contour lines). */
export function ridgeLine(profile: readonly number[], base: number, amp: number, dy: number, from = 0, to = SCENE_W, steps = 24): string {
  const pts: string[] = [];
  for (let k = 0; k <= steps; k++) {
    const x = from + ((to - from) * k) / steps;
    pts.push(`${k ? 'L' : 'M'}${r1(x)} ${r1(ridgeY(profile, x, base, amp) + dy)}`);
  }
  return pts.join(' ');
}

// ---------- hints ----------

export type Region = { h: 'left' | 'middle' | 'right'; v: 'upper' | 'middle' | 'lower' };

/** Roughly where an item sits, in thirds of the area items can be in (x 10..90, y 45..140). */
export function regionOf(item: Pick<HiddenItem, 'x' | 'y'>): Region {
  const h = item.x < 100 / 3 ? 'left' : item.x < 200 / 3 ? 'middle' : 'right';
  const v = item.y < 45 + 95 / 3 ? 'upper' : item.y < 45 + (2 * 95) / 3 ? 'middle' : 'lower';
  return { h, v };
}

/** 0..1 for the result: items found of the total. */
export const findScore = (found: number, total: number) => (total > 0 ? Math.min(1, found / total) : 1);
