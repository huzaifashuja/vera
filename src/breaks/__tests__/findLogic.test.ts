import { makeRound, type HiddenItem } from '../engine';
import {
  dunePath,
  findScore,
  fitScene,
  hitRadius,
  hitTest,
  MIN_HIT_R,
  profileAt,
  regionOf,
  ridgeY,
  SCENE_H,
  SCENE_W,
  toScene,
  toScreen,
} from '../games/find/scene';

const item = (id: string, x: number, y: number, scale = 1): HiddenItem => ({ id, x, y, scale });

describe('fitting the scene', () => {
  it('fills the width of a tall box and centres it vertically', () => {
    const fit = fitScene(300, 600);
    expect(fit.s).toBe(3);
    expect(fit.width).toBe(300);
    expect(fit.height).toBe(450);
    expect(fit.x).toBe(0);
    expect(fit.y).toBe(75);
  });

  it('fills the height of a wide box and centres it horizontally', () => {
    const fit = fitScene(400, 300);
    expect(fit.s).toBe(2);
    expect(fit.x).toBe(100);
    expect(fit.y).toBe(0);
  });

  it('converts both ways', () => {
    const fit = fitScene(400, 300);
    const p = toScreen(fit, { x: 50, y: 75 });
    expect(p).toEqual({ x: 200, y: 150 });
    expect(toScene(fit, p)).toEqual({ x: 50, y: 75 });
    expect(toScene(fitScene(0, 0), { x: 10, y: 10 })).toEqual({ x: 0, y: 0 });
  });
});

describe('hit testing', () => {
  const fit = fitScene(SCENE_W * 3, SCENE_H * 3);
  const items = [item('suki', 20, 60), item('jar', 60, 120, 0.6)];

  it('keeps every hit area at least 48 points across', () => {
    expect(hitRadius(fitScene(50, 75), { scale: 0.6 })).toBe(MIN_HIT_R);
    expect(hitRadius(fitScene(SCENE_W * 8, SCENE_H * 8), { scale: 1 })).toBeGreaterThan(MIN_HIT_R);
  });

  it('finds the item under a tap, with some slack, and misses elsewhere', () => {
    expect(hitTest(items, new Set(), fit, { x: 60, y: 180 })?.id).toBe('suki');
    expect(hitTest(items, new Set(), fit, { x: 60 + 20, y: 180 - 10 })?.id).toBe('suki');
    expect(hitTest(items, new Set(), fit, { x: 180, y: 360 })?.id).toBe('jar');
    expect(hitTest(items, new Set(), fit, { x: 250, y: 60 })).toBeNull();
  });

  it('skips items already found', () => {
    expect(hitTest(items, new Set(['suki']), fit, { x: 60, y: 180 })).toBeNull();
  });

  it('picks the nearest when two hit circles overlap', () => {
    const close = [item('star', 40, 80), item('moon', 52, 80)];
    expect(hitTest(close, new Set(), fit, { x: 50 * 3, y: 80 * 3 })?.id).toBe('moon');
  });
});

describe('scenery', () => {
  it('smooths a dune profile through its points', () => {
    const profile = [0.2, 0.8, 0.4];
    expect(profileAt(profile, 0)).toBeCloseTo(0.2);
    expect(profileAt(profile, 50)).toBeCloseTo(0.8);
    expect(profileAt(profile, 100)).toBeCloseTo(0.4);
    expect(profileAt(profile, 25)).toBeCloseTo(0.5);
    expect(profileAt([], 10)).toBe(0);
    expect(ridgeY(profile, 50, 100, 20)).toBeCloseTo(84);
  });

  it('closes each dune at the bottom of the scene', () => {
    const path = dunePath([0.5, 0.5], 100, 20, 4);
    expect(path.startsWith('M0 90')).toBe(true);
    expect(path.endsWith(`L${SCENE_W} ${SCENE_H} L0 ${SCENE_H} Z`)).toBe(true);
  });

  it('draws every round the engine makes inside the scene', () => {
    for (let seed = 1; seed < 30; seed++) {
      const round = makeRound('find_suki', 1 + (seed % 10), seed, { hour: 12, history: [] });
      if (round.kind !== 'find_suki') throw new Error('wrong round');
      expect(round.items[0].id).toBe('suki');
      for (const it of round.items) {
        expect(it.x - 8 * it.scale).toBeGreaterThanOrEqual(0);
        expect(it.x + 8 * it.scale).toBeLessThanOrEqual(SCENE_W);
        expect(it.y + 8 * it.scale).toBeLessThanOrEqual(SCENE_H);
      }
    }
  });
});

describe('hints and score', () => {
  it('names the rough area of an item', () => {
    expect(regionOf({ x: 15, y: 50 })).toEqual({ h: 'left', v: 'upper' });
    expect(regionOf({ x: 50, y: 95 })).toEqual({ h: 'middle', v: 'middle' });
    expect(regionOf({ x: 85, y: 135 })).toEqual({ h: 'right', v: 'lower' });
  });

  it('scores found of total', () => {
    expect(findScore(2, 4)).toBe(0.5);
    expect(findScore(4, 4)).toBe(1);
  });
});
