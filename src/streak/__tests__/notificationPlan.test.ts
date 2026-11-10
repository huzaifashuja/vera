import { addDays, dayKey } from '../dayKey';
import { buildNotifications, inQuietHours, medianMinutes, type NotifyPrefs } from '../notificationPlan';

const prefs: NotifyPrefs = {
  quietStartMin: 22 * 60,
  quietEndMin: 8 * 60,
  maxPerDay: 2,
  reminderMinutes: null,
  types: { reminder: true, atRisk: true, recovery: true, reengage: true },
};

const range = (start: string, n: number) => Array.from({ length: n }, (_, i) => addDays(start, i));
const at = (day: string, h: number, m = 0) => {
  const [y, mo, d] = day.split('-').map(Number);
  return new Date(y, mo - 1, d, h, m);
};
const hhmm = (ms: number) => {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

describe('notification plan', () => {
  test('median of recent completion times, default 19:00', () => {
    expect(medianMinutes([])).toBeNull();
    expect(medianMinutes([600, 1200, 700])).toBe(700);
    expect(medianMinutes([600, 700])).toBe(650);
  });

  test('quiet hours across midnight', () => {
    expect(inQuietHours(23 * 60, 22 * 60, 8 * 60)).toBe(true);
    expect(inQuietHours(3 * 60, 22 * 60, 8 * 60)).toBe(true);
    expect(inQuietHours(12 * 60, 22 * 60, 8 * 60)).toBe(false);
  });

  test('active streak, incomplete today: reminder at 19:00 and at-risk at 21:30, specific copy', () => {
    const today = '2026-03-10';
    const out = buildNotifications({
      now: at(today, 8),
      completedDays: range('2026-02-26', 12),
      recentDoneMinutes: [],
      nextAction: { title: 'One 10-minute walk', minutes: 10, behavior: 'movement' },
      prefs,
    });
    const todays = out.filter((n) => dayKey(n.atMs) === today);
    expect(todays.map((n) => hhmm(n.atMs))).toEqual(['19:00', '21:30']);
    expect(todays[0].title).toBe('12 days');
    expect(todays[0].body).toContain('One 10-minute walk');
    expect(todays[1].body).toBe('One 10-minute walk keeps it going.');
  });

  test('uses the median usual time and respects max per day', () => {
    const today = '2026-03-10';
    const out = buildNotifications({
      now: at(today, 8),
      completedDays: range('2026-03-01', 9),
      recentDoneMinutes: [18 * 60, 18 * 60 + 30, 17 * 60 + 30],
      nextAction: null,
      prefs: { ...prefs, maxPerDay: 1 },
    });
    const todays = out.filter((n) => dayKey(n.atMs) === today);
    expect(todays).toHaveLength(1);
    expect(todays[0].id).toContain('atrisk');
  });

  test('nothing for a day that is already complete', () => {
    const today = '2026-03-10';
    const out = buildNotifications({
      now: at(today, 8),
      completedDays: [...range('2026-03-01', 10)],
      recentDoneMinutes: [],
      nextAction: null,
      prefs,
    });
    expect(out.filter((n) => dayKey(n.atMs) === today)).toHaveLength(0);
  });

  test('toggled-off types and quiet hours are skipped', () => {
    const today = '2026-03-10';
    const out = buildNotifications({
      now: at(today, 8),
      completedDays: range('2026-03-01', 9),
      recentDoneMinutes: [],
      nextAction: null,
      prefs: { ...prefs, types: { ...prefs.types, atRisk: false }, reminderMinutes: 23 * 60 },
    });
    expect(out.filter((n) => dayKey(n.atMs) === today)).toHaveLength(0);
  });

  test('freeze used message the morning after, then repair message when paused', () => {
    // 7 days earn a freeze. Day 8 missed (freeze), tomorrow morning says so.
    const completed = range('2026-03-01', 7);
    const out = buildNotifications({
      now: at('2026-03-09', 6),
      completedDays: completed,
      recentDoneMinutes: [],
      nextAction: null,
      prefs,
    });
    const day9 = out.filter((n) => dayKey(n.atMs) === '2026-03-09');
    expect(day9[0].id).toBe('freeze-2026-03-09');
    expect(hhmm(day9[0].atMs)).toBe('09:00');

    // No freeze: 3 days then miss. Day 5 (lapse 2) says repair is available.
    const out2 = buildNotifications({
      now: at('2026-03-05', 6),
      completedDays: range('2026-03-01', 3),
      recentDoneMinutes: [],
      nextAction: null,
      prefs,
    });
    const day5 = out2.filter((n) => dayKey(n.atMs) === '2026-03-05');
    expect(day5[0].id).toBe('repair-2026-03-05');
    expect(day5[0].body).toBe('Do one small action today to bring back your 3 days.');
  });

  test('re-engagement only on lapse days 2 and 5 once the streak is gone, then silence', () => {
    // Last completed day 03-01 after a short run; look from 03-08 onward (streak long gone).
    const out = buildNotifications({
      now: at('2026-03-02', 6),
      completedDays: ['2026-03-01'],
      recentDoneMinutes: [],
      nextAction: null,
      prefs,
    });
    const ids = out.map((n) => n.id);
    expect(ids).toContain('repair-2026-03-03');
    expect(ids).toContain('reengage-2026-03-06');
    expect(ids.filter((i) => i.endsWith('2026-03-07'))).toHaveLength(0);
  });

  test('copy has no exclamation marks, em dashes or emoji', () => {
    const out = buildNotifications({
      now: at('2026-03-05', 6),
      completedDays: range('2026-03-01', 3),
      recentDoneMinutes: [],
      nextAction: { title: 'Wind down', minutes: 5, behavior: 'sleep' },
      prefs,
    });
    for (const n of out) {
      expect(`${n.title} ${n.body}`).not.toMatch(new RegExp('[!\u2014]|[\u{1F300}-\u{1FAFF}]', 'u'));
    }
  });

  test('one of three done: a nudge two hours later and an evening note, no streak warning', () => {
    const today = '2026-03-10';
    const out = buildNotifications({
      now: at(today, 9),
      completedDays: [...range('2026-03-01', 9), today],
      recentDoneMinutes: [],
      nextAction: { title: 'Drink a glass of water', minutes: 2, behavior: 'nutrition' },
      prefs,
      todayProgress: { done: 1, total: 3 },
    });
    const todays = out.filter((n) => dayKey(n.atMs) === today);
    expect(todays.map((n) => hhmm(n.atMs))).toEqual(['19:00', '21:30']);
    expect(todays[0].title).toBe('1 down, 2 to go');
    expect(todays[0].body).toBe('Nice start. Drink a glass of water is next, about 2 minutes.');
    expect(todays[1].title).toBe('1 of 3 done today');
  });

  test('done late in the afternoon: the nudge waits two hours', () => {
    const today = '2026-03-10';
    const out = buildNotifications({
      now: at(today, 18),
      completedDays: [today],
      recentDoneMinutes: [],
      nextAction: null,
      prefs,
      todayProgress: { done: 1, total: 3 },
    });
    const todays = out.filter((n) => dayKey(n.atMs) === today);
    expect(todays.map((n) => hhmm(n.atMs))).toEqual(['20:00', '21:30']);
  });

  test('two of three done: only the evening note', () => {
    const today = '2026-03-10';
    const out = buildNotifications({
      now: at(today, 12),
      completedDays: [today],
      recentDoneMinutes: [],
      nextAction: { title: 'Lights out by 23:00', minutes: 5, behavior: 'sleep' },
      prefs,
      todayProgress: { done: 2, total: 3 },
    });
    const todays = out.filter((n) => dayKey(n.atMs) === today);
    expect(todays).toHaveLength(1);
    expect(todays[0].title).toBe('2 of 3 done today');
    expect(todays[0].body).toBe('Today is almost finished. Lights out by 23:00 closes it before midnight.');
  });

  test('everything done: nothing more today', () => {
    const today = '2026-03-10';
    const out = buildNotifications({
      now: at(today, 12),
      completedDays: [today],
      recentDoneMinutes: [],
      nextAction: null,
      prefs,
      todayProgress: { done: 3, total: 3 },
    });
    expect(out.filter((n) => dayKey(n.atMs) === today)).toHaveLength(0);
  });
});
