import { evaluateTarget, isMetric } from './targets';

/** Pure decision for one measurable action. Kept apart from the database so it can be unit tested. */

export type MeasurableRow = {
  id: string;
  day: string;
  metric: string | null;
  target: number | null;
  done_at: number | null;
  auto_done: number;
  user_set: number;
};

export type AutoUpdate = {
  measured: number | null;
  /** Set when the app ticks the action itself. */
  doneAt?: number;
  /** True once the day is over and the result is final. */
  settled: boolean;
};

/** Days without data are retried for this long (Health Connect can sync late), then settled. */
export const UNKNOWN_GRACE_DAYS = 2;

/**
 * @param dayEndMs the last second of the action's day (local time)
 * @param daysAgo 0 for today, 1 for yesterday and so on
 */
export function decideAuto(
  row: MeasurableRow,
  measured: number | null,
  nowMs: number,
  dayEndMs: number,
  daysAgo: number
): AutoUpdate | null {
  if (!isMetric(row.metric) || row.target == null) return null;
  const dayOver = daysAgo > 0;
  const status = evaluateTarget(row.metric, row.target, measured, dayOver);
  const settled = dayOver && (status !== 'unknown' || daysAgo > UNKNOWN_GRACE_DAYS);
  // The user's own tick, or an untick of an automatic one, is never changed.
  const userDecides = (row.done_at != null && row.auto_done === 0) || row.user_set === 1;
  if (status === 'met' && row.done_at == null && !userDecides) {
    // A past day's tick lands on that day, so it counts toward that day's streak.
    return { measured, settled, doneAt: dayOver ? dayEndMs : nowMs };
  }
  return { measured, settled };
}
