import { addDays, dayKey, diffDays } from '../dayKey';
import { buildStrip, computeStreak } from '../streakEngine';

const range = (start: string, n: number) => Array.from({ length: n }, (_, i) => addDays(start, i));

describe('streakEngine', () => {
  test('normal increment over consecutive days', () => {
    const { state } = computeStreak(['2026-03-01', '2026-03-02', '2026-03-03'], '2026-03-03');
    expect(state.current).toBe(3);
    expect(state.longest).toBe(3);
    expect(state.totalActiveDays).toBe(3);
    expect(state.status).toBe('active');
    expect(state.todayDone).toBe(true);
    expect(state.milestoneToday).toBe(3);
  });

  test('today open does not break the streak', () => {
    const { state } = computeStreak(['2026-03-01', '2026-03-02'], '2026-03-03');
    expect(state.current).toBe(2);
    expect(state.status).toBe('active');
    expect(state.todayDone).toBe(false);
    expect(state.lapseDays).toBe(1);
  });

  test('double completion on the same day counts once', () => {
    const { state } = computeStreak(['2026-03-01', '2026-03-01', '2026-03-01'], '2026-03-01');
    expect(state.current).toBe(1);
    expect(state.totalActiveDays).toBe(1);
  });

  test('a missed day with a freeze keeps the streak', () => {
    const days = [...range('2026-03-01', 7), '2026-03-09'];
    const { state, outcomes } = computeStreak(days, '2026-03-09');
    expect(outcomes['2026-03-08'].usedFreeze).toBe(true);
    expect(state.current).toBe(8);
    expect(state.freezes).toBe(0);
    expect(state.status).toBe('active');
  });

  test('a missed day without a freeze pauses, then one action repairs it', () => {
    const days = ['2026-03-01', '2026-03-02', '2026-03-03'];
    const paused = computeStreak(days, '2026-03-05');
    expect(paused.state.status).toBe('paused');
    expect(paused.state.current).toBe(3);
    expect(paused.state.pausedStreak).toBe(3);
    expect(paused.state.repairUntilDay).toBe('2026-03-06');

    const fixed = computeStreak([...days, '2026-03-05'], '2026-03-05');
    expect(fixed.state.status).toBe('active');
    expect(fixed.state.current).toBe(4);
    expect(fixed.outcomes['2026-03-04'].repaired).toBe(true);
    expect(fixed.state.longest).toBe(4);
  });

  test('repair works on the last day of the window', () => {
    const days = ['2026-03-01', '2026-03-02', '2026-03-03', '2026-03-06'];
    const { state, outcomes } = computeStreak(days, '2026-03-06');
    expect(state.status).toBe('active');
    expect(state.current).toBe(4);
    expect(outcomes['2026-03-04'].repaired).toBe(true);
    expect(outcomes['2026-03-05'].repaired).toBe(true);
  });

  test('repair window expiry resets current but keeps longest and total', () => {
    const days = ['2026-03-01', '2026-03-02', '2026-03-03', '2026-03-04'];
    const { state } = computeStreak(days, '2026-03-08');
    expect(state.status).toBe('idle');
    expect(state.current).toBe(0);
    expect(state.longest).toBe(4);
    expect(state.totalActiveDays).toBe(4);
    expect(state.lapseDays).toBe(4);
  });

  test('a late return after expiry starts at 1 and keeps longest', () => {
    const days = ['2026-03-01', '2026-03-02', '2026-03-03', '2026-03-10'];
    const { state } = computeStreak(days, '2026-03-10');
    expect(state.current).toBe(1);
    expect(state.longest).toBe(3);
    expect(state.totalActiveDays).toBe(4);
  });

  test('freezes are earned every 7 days and capped at 2', () => {
    const seven = computeStreak(range('2026-03-01', 7), '2026-03-07').state;
    expect(seven.freezes).toBe(1);
    const fourteen = computeStreak(range('2026-03-01', 14), '2026-03-14').state;
    expect(fourteen.freezes).toBe(2);
    const twentyOne = computeStreak(range('2026-03-01', 21), '2026-03-21').state;
    expect(twentyOne.freezes).toBe(2);
  });

  test('milestones are only reported on the day they are reached', () => {
    const hit = computeStreak(range('2026-03-01', 7), '2026-03-07').state;
    expect(hit.milestoneToday).toBe(7);
    const next = computeStreak(range('2026-03-01', 7), '2026-03-08').state;
    expect(next.milestoneToday).toBeNull();
  });

  test('day keys are local and stable across a daylight saving change', () => {
    expect(addDays('2026-03-28', 1)).toBe('2026-03-29');
    expect(addDays('2026-03-29', 1)).toBe('2026-03-30');
    expect(addDays('2026-10-24', 2)).toBe('2026-10-26');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2024-02-28', 1)).toBe('2024-02-29');
    expect(diffDays('2026-03-30', '2026-03-28')).toBe(2);
    // 23:30 local on the 5th is still the 5th whatever the UTC offset.
    expect(dayKey(new Date(2026, 2, 5, 23, 30))).toBe('2026-03-05');
    expect(dayKey(new Date(2026, 2, 5, 0, 5))).toBe('2026-03-05');
  });

  test('strip model marks done, freeze, repaired, missed, today and future', () => {
    // Days 1 to 7 done (freeze earned), 8 missed (freeze used), 9 done, 10 missed, 11 done.
    const days = [...range('2026-03-01', 7), '2026-03-09', '2026-03-11'];
    const { outcomes } = computeStreak(days, '2026-03-11');
    const strip = buildStrip(outcomes, '2026-03-11');
    expect(strip).toHaveLength(14);
    const byDay = Object.fromEntries(strip.map((s) => [s.day, s]));
    expect(byDay['2026-03-08'].status).toBe('freeze');
    expect(byDay['2026-03-09'].status).toBe('done');
    expect(byDay['2026-03-10'].status).toBe('repaired');
    expect(byDay['2026-03-11'].status).toBe('today');
    expect(byDay['2026-03-11'].done).toBe(true);
    expect(byDay['2026-03-12'].status).toBe('future');
    expect(strip[0].day).toBe('2026-02-28');
    expect(strip[0].status).toBe('before');
  });

  test('strip shows an unrepaired miss as missed', () => {
    const { outcomes } = computeStreak(['2026-03-01', '2026-03-02', '2026-03-07'], '2026-03-12');
    const strip = buildStrip(outcomes, '2026-03-12');
    expect(strip.find((s) => s.day === '2026-03-03')?.status).toBe('missed');
  });
});
