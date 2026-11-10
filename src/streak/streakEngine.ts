import { addDays, diffDays, type DayKey } from './dayKey';

/**
 * Pure streak engine. The whole state is replayed from the set of days with at least
 * one finished action, so the result is deterministic and easy to test.
 *
 * Rules
 * - A day is complete when at least one action was done on it.
 * - The streak grows by one for each complete day (once per day, however many actions).
 * - Every 7 consecutive complete days earns one freeze, holding at most 2.
 * - A missed day with a freeze uses it automatically and the streak is kept.
 * - A missed day without a freeze pauses the streak. The repair window covers the
 *   next two calendar days (48 hours). One finished action inside it restores the
 *   streak (the missed days are bridged, and the comeback day counts as one more day).
 * - When the window closes the current streak goes to 0. Longest and total active days stay.
 */

export const MILESTONES = [3, 7, 14, 30, 50] as const;
export const FREEZE_EVERY = 7;
export const MAX_FREEZES = 2;
export const REPAIR_WINDOW_DAYS = 2;

export type StreakStatus = 'idle' | 'active' | 'paused';

export type DayOutcome = {
  completed: boolean;
  usedFreeze: boolean;
  repaired: boolean;
};

export type StreakState = {
  current: number;
  longest: number;
  totalActiveDays: number;
  freezes: number;
  /** Consecutive complete days toward the next freeze. */
  run: number;
  status: StreakStatus;
  todayDone: boolean;
  lastCompletedDay: DayKey | null;
  /** Streak length held while paused, shown in the repair banner. */
  pausedStreak: number;
  /** First missed day of the current pause. */
  pausedDay: DayKey | null;
  /** Last day on which a comeback action still repairs (inclusive). */
  repairUntilDay: DayKey | null;
  /** Days since the last complete day (0 when today is complete). Null if never. */
  lapseDays: number | null;
  /** A milestone reached by today's completion, if any. */
  milestoneToday: number | null;
};

export type StreakResult = {
  state: StreakState;
  outcomes: Record<DayKey, DayOutcome>;
};

const emptyOutcome = (): DayOutcome => ({ completed: false, usedFreeze: false, repaired: false });

export function computeStreak(completedDays: Iterable<DayKey>, today: DayKey): StreakResult {
  const done = new Set<DayKey>();
  for (const d of completedDays) if (d <= today) done.add(d);

  const outcomes: Record<DayKey, DayOutcome> = {};
  const state: StreakState = {
    current: 0,
    longest: 0,
    totalActiveDays: 0,
    freezes: 0,
    run: 0,
    status: 'idle',
    todayDone: done.has(today),
    lastCompletedDay: null,
    pausedStreak: 0,
    pausedDay: null,
    repairUntilDay: null,
    lapseDays: null,
    milestoneToday: null,
  };

  if (done.size === 0) return { state, outcomes };

  const first = [...done].sort()[0];
  const out = (d: DayKey) => (outcomes[d] ??= emptyOutcome());

  for (let d = first; d <= today; d = addDays(d, 1)) {
    // A pause expires once its repair window has passed.
    if (state.status === 'paused' && state.repairUntilDay !== null && d > state.repairUntilDay) {
      state.status = 'idle';
      state.current = 0;
      state.run = 0;
      state.pausedStreak = 0;
      state.pausedDay = null;
      state.repairUntilDay = null;
    }

    if (done.has(d)) {
      out(d).completed = true;
      if (state.status === 'paused' && state.pausedDay) {
        for (let g = state.pausedDay; g < d; g = addDays(g, 1)) out(g).repaired = true;
        state.current = state.pausedStreak + 1;
        state.pausedStreak = 0;
        state.pausedDay = null;
        state.repairUntilDay = null;
      } else {
        state.current += 1;
      }
      state.status = 'active';
      state.run += 1;
      state.totalActiveDays += 1;
      state.lastCompletedDay = d;
      if (state.current > state.longest) state.longest = state.current;
      if (state.run % FREEZE_EVERY === 0) state.freezes = Math.min(MAX_FREEZES, state.freezes + 1);
      continue;
    }

    // Not complete. Today is still open, so it cannot be a miss yet.
    if (d === today) break;

    if (state.status === 'active') {
      if (state.freezes > 0) {
        state.freezes -= 1;
        out(d).usedFreeze = true;
      } else {
        state.status = 'paused';
        state.pausedStreak = state.current;
        state.pausedDay = d;
        state.repairUntilDay = addDays(d, REPAIR_WINDOW_DAYS);
      }
    }
  }

  state.lapseDays = state.lastCompletedDay ? diffDays(today, state.lastCompletedDay) : null;
  if (state.todayDone && (MILESTONES as readonly number[]).includes(state.current)) {
    state.milestoneToday = state.current;
  }
  return { state, outcomes };
}

export type StripDayStatus = 'done' | 'freeze' | 'repaired' | 'missed' | 'today' | 'future' | 'before';

export type StripDay = {
  day: DayKey;
  status: StripDayStatus;
  /** Only meaningful for status "today": the day is already complete. */
  done: boolean;
};

/**
 * The 14-day strip: `past` days before today, today, and the rest ahead.
 * "before" marks days older than the first recorded activity (nothing to show yet).
 */
export function buildStrip(
  outcomes: Record<DayKey, DayOutcome>,
  today: DayKey,
  length = 14,
  past = 11
): StripDay[] {
  const keys = Object.keys(outcomes).sort();
  const firstDay = keys[0] ?? null;
  const days: StripDay[] = [];
  for (let i = -past; i < length - past; i += 1) {
    const day = addDays(today, i);
    if (i > 0) {
      days.push({ day, status: 'future', done: false });
      continue;
    }
    const o = outcomes[day];
    if (i === 0) {
      days.push({ day, status: 'today', done: !!o?.completed });
      continue;
    }
    let status: StripDayStatus;
    if (o?.completed) status = 'done';
    else if (o?.usedFreeze) status = 'freeze';
    else if (o?.repaired) status = 'repaired';
    else if (firstDay && day > firstDay) status = 'missed';
    else status = 'before';
    days.push({ day, status, done: false });
  }
  return days;
}

export function nextMilestone(current: number): number | null {
  return MILESTONES.find((m) => m > current) ?? null;
}
