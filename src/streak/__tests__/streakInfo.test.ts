import { addDays } from '../dayKey';
import { computeStreak } from '../streakEngine';
import { nextFreezeIn, RULES, standing } from '../streakInfo';

/** Days from [start], [n] in a row. */
const run = (start: string, n: number) => Array.from({ length: n }, (_, i) => addDays(start, i));

describe('what the streak card says about your streak', () => {
  test('no streak yet: start one today', () => {
    expect(standing(computeStreak([], '2026-11-16').state, '2026-11-16')).toEqual({ kind: 'start' });
  });

  test('a running streak shows freezes held and days to the next one', () => {
    // 3 days done up to yesterday; today not done yet.
    const { state } = computeStreak(run('2026-11-13', 3), '2026-11-16');
    expect(standing(state, '2026-11-16')).toEqual({ kind: 'active', freezes: 0, nextIn: 4 });
  });

  test('7 days in a row earns a freeze, and the count to the next starts again', () => {
    const { state } = computeStreak(run('2026-11-10', 7), '2026-11-16');
    expect(standing(state, '2026-11-16')).toEqual({ kind: 'active', freezes: 1, nextIn: RULES.freezeEvery });
  });

  test('freezes are capped at 2: no next one while full', () => {
    const { state } = computeStreak(run('2026-11-01', 14), '2026-11-14');
    expect(state.freezes).toBe(RULES.maxFreezes);
    expect(nextFreezeIn(state)).toBeNull();
  });

  test('the 10-day example: a freeze covers Monday, Tuesday pauses it until Thursday', () => {
    // 10 days in a row ending Sunday 15 November (one freeze earned on day 7).
    const done = run('2026-11-06', 10);
    expect(computeStreak(done, '2026-11-15').state.freezes).toBe(1);
    // Tuesday: Monday was covered by the freeze, nothing paused yet.
    const tue = computeStreak(done, '2026-11-17').state;
    expect(standing(tue, '2026-11-17')).toMatchObject({ kind: 'active', freezes: 0 });
    // Wednesday: Tuesday was missed with no freeze left. Paused, savable Wednesday and Thursday.
    const wed = computeStreak(done, '2026-11-18').state;
    expect(standing(wed, '2026-11-18')).toEqual({ kind: 'paused', days: 10, until: '2026-11-19', daysLeft: 2 });
    // Thursday: the last day to bring it back.
    expect(standing(computeStreak(done, '2026-11-19').state, '2026-11-19')).toMatchObject({ kind: 'paused', daysLeft: 1 });
    // Friday: it ran out. Start again.
    expect(standing(computeStreak(done, '2026-11-20').state, '2026-11-20')).toEqual({ kind: 'start' });
  });
});
