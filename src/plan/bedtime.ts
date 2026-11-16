import type { BaselineAnswers } from '../db/settings';

/**
 * The user's usual bedtime, in minutes after midnight, for the wind-down check-in (the hour before
 * it, when that hour starts before 21:00). Worked out on the phone and pushed to the accessibility
 * service as `bedtimeMin`; it never leaves the phone. Pure, unit tested.
 */

const DAY_MIN = 24 * 60;

/** The middle of each setup answer (the answer itself is a range). */
export const BASELINE_BEDTIME_MIN: Record<NonNullable<BaselineAnswers['bedtime']>, number> = {
  before_22: 22 * 60,
  '22_23': 22 * 60 + 30,
  '23_00': 23 * 60 + 30,
  '00_01': 30,
  after_01: 60 + 30,
};

/**
 * The average of bedtimes given as minutes after midnight. Times before noon count as after
 * midnight (00:30 is 24:30), so 23:30 and 00:30 average to 00:00, not 12:00.
 */
export function averageBedtimeMin(minutes: number[]): number | null {
  const xs = minutes.filter((m) => Number.isFinite(m) && m >= 0 && m < DAY_MIN);
  if (!xs.length) return null;
  const shifted = xs.map((m) => (m < 12 * 60 ? m + DAY_MIN : m));
  const mean = Math.round(shifted.reduce((a, b) => a + b, 0) / shifted.length);
  return mean % DAY_MIN;
}

/**
 * First choice: the average Health Connect sleep start. Else the setup answer. Else null (no
 * wind-down window).
 */
export function usualBedtimeMin(healthStartMinutes: number[], baseline: BaselineAnswers | null): number | null {
  const fromHealth = averageBedtimeMin(healthStartMinutes);
  if (fromHealth != null) return fromHealth;
  const answer = baseline?.bedtime;
  return answer ? (BASELINE_BEDTIME_MIN[answer] ?? null) : null;
}
