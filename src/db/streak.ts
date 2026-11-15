import { computeStreak, type DayOutcome, type StreakResult } from '../streak/streakEngine';
import { dayKey } from '../streak/dayKey';
import { getCompletedDays } from './actions';
import { getDb, serialTransaction } from './index';

/**
 * Replays the streak from finished actions and stores the result in streak_state and
 * outcome_log. The engine is pure; this is the only place that writes its output.
 */
export async function recomputeStreak(now = new Date()): Promise<StreakResult> {
  const today = dayKey(now);
  const completed = await getCompletedDays();
  const result = computeStreak(completed, today);
  const { state, outcomes } = result;
  const db = await getDb();
  await serialTransaction(async (db) => {
    await db.runAsync(
      `INSERT OR REPLACE INTO streak_state
        (id, current, longest, total_active, freezes, run, status, paused_streak, paused_day, repair_until, last_completed_day, updated_at)
        VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      state.current,
      state.longest,
      state.totalActiveDays,
      state.freezes,
      state.run,
      state.status,
      state.pausedStreak,
      state.pausedDay,
      state.repairUntilDay,
      state.lastCompletedDay,
      now.getTime()
    );
    await db.runAsync('DELETE FROM outcome_log');
    for (const [day, o] of Object.entries(outcomes) as [string, DayOutcome][]) {
      await db.runAsync(
        'INSERT INTO outcome_log (day, completed, used_freeze, repaired) VALUES (?, ?, ?, ?)',
        day,
        o.completed ? 1 : 0,
        o.usedFreeze ? 1 : 0,
        o.repaired ? 1 : 0
      );
    }
  });
  return result;
}
