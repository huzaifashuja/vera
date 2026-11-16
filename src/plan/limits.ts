import type { DailyAggregate } from '../../modules/accessibility-reader';
import { config } from '../config';
import type { Settings } from '../db/settings';

/**
 * The limits behind every check-in. The daily plan sets them from the user's own numbers
 * (supabase/functions/generate-plan/limits.ts holds the same names and bounds); the user can change
 * any of them, and once they do that limit is theirs until they choose the plan's number again.
 */
export type LimitKey =
  | 'daily_videos'
  | 'daily_screen_minutes'
  | 'brainrot_minutes'
  | 'long_session_minutes'
  | 'late_night_minutes'
  | 'in_bed_minutes'
  | 'winddown_minutes'
  | 'lying_day_minutes';

/**
 * Default in-bed limit: Kheirinejad and others 2022 (src/research/references.ts) found every 10 minutes
 * of phone use in bed went with about 9 more minutes awake that night.
 */
export const IN_BED_DEFAULT_MIN = 10;

/**
 * Lying down in the hour before the usual bedtime, when that hour starts before 21:00. A product
 * rule (the default box limit), not a study number.
 */
export const WINDDOWN_DEFAULT_MIN = 15;

/** Lying down in the day before Suki suggests sitting up: a posture break, a product rule. */
export const LYING_DAY_DEFAULT_MIN = 30;

/** The latest plan's limits; older plans may lack the ones added later. */
export type PlanLimits = Partial<Record<LimitKey, number>>;

export const LIMIT_KEYS: LimitKey[] = [
  'daily_videos',
  'daily_screen_minutes',
  'brainrot_minutes',
  'long_session_minutes',
  'late_night_minutes',
  'in_bed_minutes',
  'winddown_minutes',
  'lying_day_minutes',
];

/** Same bounds as the server. 0 (off) is only possible when the user turns a daily limit off. */
export const LIMIT_BOUNDS: Record<LimitKey, { min: number; max: number }> = {
  daily_videos: { min: 20, max: 300 },
  daily_screen_minutes: { min: 30, max: 480 },
  brainrot_minutes: { min: 5, max: 20 },
  long_session_minutes: { min: 10, max: 60 },
  late_night_minutes: { min: 5, max: 30 },
  in_bed_minutes: { min: 5, max: 20 },
  winddown_minutes: { min: 5, max: 30 },
  lying_day_minutes: { min: 15, max: 60 },
};

/** The settings field that holds each limit's value in use. */
export const LIMIT_FIELD = {
  daily_videos: 'reelDailyLimit',
  daily_screen_minutes: 'screenTimeDailyLimit',
  brainrot_minutes: 'brainrotLimitMin',
  long_session_minutes: 'longSessionMin',
  late_night_minutes: 'lateNightMin',
  in_bed_minutes: 'inBedMin',
  winddown_minutes: 'winddownMin',
  lying_day_minutes: 'lyingDayMin',
} as const satisfies Record<LimitKey, keyof Settings>;

type LimitSettings = Pick<Settings, (typeof LIMIT_FIELD)[LimitKey] | 'limitsByUser' | 'planLimits'>;

export function clampLimit(key: LimitKey, value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  const { min, max } = LIMIT_BOUNDS[key];
  return Math.min(max, Math.max(min, Math.round(value)));
}

/** The value in use for a limit: the user's or the plan's, else the .env default. */
export function limitValue(s: LimitSettings, key: LimitKey): number {
  switch (key) {
    case 'daily_videos':
      return s.reelDailyLimit;
    case 'daily_screen_minutes':
      return s.screenTimeDailyLimit;
    case 'brainrot_minutes':
      return s.brainrotLimitMin ?? config.nudgeThresholds.brainrot;
    case 'long_session_minutes':
      return s.longSessionMin ?? config.nudgeThresholds.long_session;
    case 'late_night_minutes':
      return s.lateNightMin ?? config.nudgeThresholds.late_night;
    case 'in_bed_minutes':
      return s.inBedMin ?? IN_BED_DEFAULT_MIN;
    case 'winddown_minutes':
      return s.winddownMin ?? WINDDOWN_DEFAULT_MIN;
    case 'lying_day_minutes':
      return s.lyingDayMin ?? LYING_DAY_DEFAULT_MIN;
  }
}

/** Where the number in use came from, for the label under each control. */
export function limitSource(s: LimitSettings, key: LimitKey): 'user' | 'plan' | 'default' {
  if (s.limitsByUser.includes(key)) return 'user';
  return s.planLimits?.[key] != null && s.planLimits[key] === limitValue(s, key) ? 'plan' : 'default';
}

/**
 * Settings changes for a new plan's limits: every limit the user has not set takes the plan's
 * number. The plan's numbers are kept too, so the user can go back to them later.
 */
/** Limits added after the first plans: a plan without them still applies the rest. */
const LATER_KEYS: LimitKey[] = ['in_bed_minutes', 'winddown_minutes', 'lying_day_minutes'];

export function applyPlanLimits(s: LimitSettings, raw: unknown): Partial<LimitSettings> | null {
  if (!raw || typeof raw !== 'object') return null;
  const plan = {} as PlanLimits;
  for (const key of LIMIT_KEYS) {
    const v = clampLimit(key, (raw as Record<string, unknown>)[key]);
    if (v != null) plan[key] = v;
    // Plans made before a limit existed (the in-bed limit came later) simply leave it as it is;
    // any other gap means an incomplete answer, which changes nothing.
    else if (!LATER_KEYS.includes(key)) return null;
  }
  const patch: Partial<LimitSettings> = { planLimits: { ...s.planLimits, ...plan } as PlanLimits };
  for (const key of LIMIT_KEYS) {
    if (plan[key] == null || s.limitsByUser.includes(key)) continue;
    if (limitValue(s, key) !== plan[key]) (patch as Record<string, number>)[LIMIT_FIELD[key]] = plan[key];
  }
  return patch;
}

/** The user changes a limit: it becomes theirs, so later plans leave it alone. */
export function userSetsLimit(s: LimitSettings, key: LimitKey, value: number): Partial<LimitSettings> {
  return {
    [LIMIT_FIELD[key]]: value,
    limitsByUser: s.limitsByUser.includes(key) ? s.limitsByUser : [...s.limitsByUser, key],
  } as Partial<LimitSettings>;
}

/** Back to the plan's number: the limit follows the plan again from now on. */
export function usePlanLimit(s: LimitSettings, key: LimitKey): Partial<LimitSettings> | null {
  const v = s.planLimits?.[key];
  if (v == null) return null;
  return {
    [LIMIT_FIELD[key]]: v,
    limitsByUser: s.limitsByUser.filter((k) => k !== key),
  } as Partial<LimitSettings>;
}

/**
 * Recent use for the planner: averages over the past days that have data (today is not over,
 * so it is left out), plus the limits in use and which ones the user set. Numbers only.
 */
export function usageForPlan(aggs: DailyAggregate[], today: string, s: LimitSettings) {
  const past = aggs.filter((a) => a.day < today && (a.reels > 0 || a.totalTargetMinutes > 0));
  const avg = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null);
  return {
    days: past.length,
    avg_videos_per_day: avg(past.map((a) => a.reels)),
    // Days without a screen-time reading (no usage access) are left out rather than counted as 0.
    avg_screen_minutes_per_day: avg(past.map((a) => a.totalTargetMinutes).filter((m) => m > 0)),
    // Minutes of short videos in bed (phone sensors), averaged over evenings that had any.
    avg_in_bed_minutes_per_day: avg(
      past.map((a) => (a.flags as Record<string, { minutes: number }> | undefined)?.in_bed?.minutes ?? 0).filter((m) => m > 0),
    ),
    current_limits: Object.fromEntries(LIMIT_KEYS.map((k) => [k, limitValue(s, k)])),
    set_by_user: s.limitsByUser,
  };
}
