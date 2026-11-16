import { diffDays, type DayKey } from './dayKey';
import { FREEZE_EVERY, MAX_FREEZES, REPAIR_WINDOW_DAYS, type StreakState } from './streakEngine';

/**
 * What the streak card and its "How your streak works" sheet say about the user's own streak right
 * now: freezes held and how far the next one is, or how long a paused streak can still be saved.
 * Pure, unit tested (src/streak/__tests__/streakInfo.test.ts). The rules themselves are the
 * engine's constants, so the explanation can never drift from what the code does.
 */

export type StreakStanding =
  /** No streak yet, or it ran out: one task today starts one. */
  | { kind: 'start' }
  /** Paused after a missed day with no freeze: one task by [until] (inclusive) brings it back. */
  | { kind: 'paused'; days: number; until: DayKey; daysLeft: number }
  /** Running: [freezes] held, the next one after [nextIn] more counted days (null when full). */
  | { kind: 'active'; freezes: number; nextIn: number | null };

export const RULES = { freezeEvery: FREEZE_EVERY, maxFreezes: MAX_FREEZES, repairDays: REPAIR_WINDOW_DAYS } as const;

/** Counted days still needed for the next freeze, today included when it is not done yet. Null when full. */
export function nextFreezeIn(state: Pick<StreakState, 'freezes' | 'run'>): number | null {
  if (state.freezes >= MAX_FREEZES) return null;
  const into = state.run % FREEZE_EVERY;
  return FREEZE_EVERY - into;
}

export function standing(state: StreakState, today: DayKey): StreakStanding {
  if (state.status === 'paused' && state.repairUntilDay) {
    return {
      kind: 'paused',
      days: state.pausedStreak,
      until: state.repairUntilDay,
      daysLeft: Math.max(0, diffDays(state.repairUntilDay, today)) + 1,
    };
  }
  if (state.status === 'active' && state.current > 0) {
    return { kind: 'active', freezes: state.freezes, nextIn: nextFreezeIn(state) };
  }
  return { kind: 'start' };
}
