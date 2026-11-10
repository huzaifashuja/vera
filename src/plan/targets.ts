/**
 * Measurable tasks: a plan action can carry one target that the app checks against the day's data
 * (steps from Health Connect, screen time from Android usage stats). Pure logic, unit tested.
 */

export type Metric = 'steps' | 'short_video_minutes' | 'screen_time_minutes';

export const METRICS: Metric[] = ['steps', 'short_video_minutes', 'screen_time_minutes'];

/** "at least" targets are met once reached; "at most" targets can only be met when the day is over. */
export const DIRECTION: Record<Metric, 'min' | 'max'> = {
  steps: 'min',
  short_video_minutes: 'max',
  screen_time_minutes: 'max',
};

export type ActionTarget = { metric: Metric; value: number };

export type TargetStatus = 'met' | 'missed' | 'pending' | 'unknown';

export function isMetric(value: unknown): value is Metric {
  return typeof value === 'string' && (METRICS as string[]).includes(value);
}

/**
 * Where a target stands. [measured] is null when the data is not available (no permission).
 * An "at most" target is missed as soon as it is passed, and met only once its day is over.
 */
export function evaluateTarget(metric: Metric, target: number, measured: number | null, dayOver: boolean): TargetStatus {
  if (measured == null || !Number.isFinite(measured)) return 'unknown';
  if (DIRECTION[metric] === 'min') {
    if (measured >= target) return 'met';
    return dayOver ? 'missed' : 'pending';
  }
  if (measured > target) return 'missed';
  return dayOver ? 'met' : 'pending';
}
