import { guide } from '../../i18n/guide';
import { TAB_COUNT, tabBarHeight, tabCenterX, tabRing } from '../guideLayout';

describe('tabCenterX', () => {
  it('puts each of the five tabs at the middle of its fifth', () => {
    expect([0, 1, 2, 3, 4].map((i) => tabCenterX(i, 400))).toEqual([40, 120, 200, 280, 360]);
  });

  it('keeps an out-of-range index on the bar', () => {
    expect(tabCenterX(-1, 400)).toBe(40);
    expect(tabCenterX(9, 400)).toBe(360);
  });
});

describe('tabRing', () => {
  it('centres the ring on the tab and inside the bar', () => {
    for (const inset of [0, 24, 48]) {
      for (let i = 0; i < TAB_COUNT; i++) {
        const r = tabRing(i, 390, inset, 8);
        expect(r.left + r.width / 2).toBeCloseTo(tabCenterX(i, 390));
        expect(r.width).toBeLessThanOrEqual(390 / TAB_COUNT);
        expect(r.bottom).toBeGreaterThanOrEqual(0);
        expect(r.bottom + r.height).toBeLessThanOrEqual(tabBarHeight(inset));
      }
    }
  });
});

describe('guide copy', () => {
  it('has one step per tab, each a short title and 2 or 3 points under 80 characters', () => {
    expect(guide.steps).toHaveLength(TAB_COUNT);
    for (const { title, points } of guide.steps) {
      expect(title.length).toBeGreaterThan(0);
      expect(title.length).toBeLessThan(20);
      expect(points.length).toBeGreaterThanOrEqual(2);
      expect(points.length).toBeLessThanOrEqual(3);
      for (const line of [title, ...points]) {
        expect(line.length).toBeLessThan(80);
        // No em dashes, middle dots or exclamation marks.
        expect(line).not.toMatch(/[—·!]/);
      }
    }
    expect(guide.count(2, 5)).toBe('2 of 5');
  });
});
