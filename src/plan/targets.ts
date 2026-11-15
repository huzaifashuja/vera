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

/** Same ranges as the plan function (supabase/functions/generate-plan/progression.ts). */
export const TARGET_LIMITS: Record<Metric, [number, number]> = {
  steps: [1_000, 20_000],
  short_video_minutes: [15, 360],
  screen_time_minutes: [60, 720],
};

const inRange = (metric: Metric, n: number) =>
  Number.isFinite(n) && n >= TARGET_LIMITS[metric][0] && n <= TARGET_LIMITS[metric][1];

const STEPS_RE = /(\d{1,3}(?:[,.  ]\d{3})+|\d+(?:\.\d+)?)\s*(k)?\s*steps?\b/i;
const LIMIT_RE =
  /\b(?:under|less than|below|at most|no more than|max(?:imum)?(?: of)?|cap(?:ped)? (?:it )?at|limit(?: it)? to|keep(?: it)? to|within)\s+(\d+(?:\.\d+)?)\s*(h|hrs?|hours?|m|mins?|minutes?)\b(?:\s*(?:and\s*)?(\d+)\s*(?:m|mins?|minutes?)\b)?/i;
const VIDEO_APPS_RE = /instagram|tiktok|youtube|reels?\b|shorts\b|video apps?|short[- ]videos?|scroll/i;
const PHONE_RE = /screen ?time|phone/i;

/**
 * The target a task's title states when the plan left the target field out ("Walk 1,500 steps
 * today", "Keep screen time under 7 hours"), so the task still shows its progress and is ticked
 * from the day's data. Only for the behaviour the metric belongs to, and only a number inside the
 * plan function's range, kept exactly as the title says it. Null otherwise.
 */
export function targetFromTitle(title: string, behavior: string): ActionTarget | null {
  if (behavior === 'movement') {
    const m = STEPS_RE.exec(title);
    if (!m) return null;
    const n = Math.round(Number(m[1].replace(/[,.  ](?=\d{3}\b)/g, '')) * (m[2] ? 1000 : 1));
    return inRange('steps', n) ? { metric: 'steps', value: n } : null;
  }
  if (behavior === 'screen_time') {
    const m = LIMIT_RE.exec(title);
    if (!m) return null;
    const metric: Metric | null = VIDEO_APPS_RE.test(title) ? 'short_video_minutes' : PHONE_RE.test(title) ? 'screen_time_minutes' : null;
    if (!metric) return null;
    const amount = Number(m[1]);
    const minutes = Math.round((/^h/i.test(m[2]) ? amount * 60 : amount) + (m[3] ? Number(m[3]) : 0));
    return inRange(metric, minutes) ? { metric, value: minutes } : null;
  }
  return null;
}
