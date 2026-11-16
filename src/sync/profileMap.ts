import type { BaselineAnswers, Behavior, Settings } from '../db/settings';
import { LIMIT_KEYS } from '../plan/limits';

/**
 * Which settings follow the user to a new phone, and how they map to their `profiles` row.
 * Pure, unit tested. Phone-only settings (data sources, Health Connect choices, model downloads,
 * Wi-Fi only) never leave this phone. The daily verse preference travels, so a new phone knows
 * whether to show verses, but only once the user has answered the question.
 */

/** Same list as BEHAVIORS in src/db/settings.ts (kept here so this file needs no database import). */
const GOALS: Behavior[] = ['movement', 'sleep', 'nutrition', 'smoking', 'screen_time'];

export const PORTABLE_KEYS = [
  'reminderMinutes',
  'quietStartMin',
  'quietEndMin',
  'maxPerDay',
  'types',
  'nudgesEnabled',
  'nudgesOff',
  'reelDailyLimit',
  'screenTimeDailyLimit',
  // The other check-in limits, which of them the user set, and the plan's last numbers.
  'brainrotLimitMin',
  'longSessionMin',
  'lateNightMin',
  'inBedMin',
  'winddownMin',
  'lyingDayMin',
  'limitsByUser',
  'planLimits',
  // The opt-in daily Quran verse: shown or not. Which verses were shown stays on the phone.
  'faithVerse',
] as const satisfies readonly (keyof Settings)[];

type PortableKey = (typeof PORTABLE_KEYS)[number];

/** Keys that, when changed, should be saved to the profile. */
export const PROFILE_KEYS: readonly (keyof Settings)[] = ['goals', 'baseline', 'language', 'onboardingDone', ...PORTABLE_KEYS];

export type ProfileRow = {
  goals: string[];
  language: string;
  baseline: BaselineAnswers | null;
  settings: Partial<Pick<Settings, PortableKey>>;
  onboarding_done: boolean;
};

/**
 * [faithAnswered]: whether the verse question was answered on this phone. Until then the
 * preference is left out, so a default "off" is never saved as the user's answer.
 */
export function profileFromSettings(s: Settings, { faithAnswered = false }: { faithAnswered?: boolean } = {}): ProfileRow {
  const portable: Partial<Pick<Settings, PortableKey>> = {};
  for (const key of PORTABLE_KEYS) (portable as Record<string, unknown>)[key] = s[key];
  if (!faithAnswered) delete portable.faithVerse;
  return {
    goals: s.goals,
    language: s.language,
    baseline: s.baseline,
    settings: portable,
    onboarding_done: s.onboardingDone,
  };
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isMinutesOrNull = (v: unknown) => v === null || (isNum(v) && v > 0 && v <= 480);
const isMinuteOfDay = (v: unknown): v is number => isNum(v) && v >= 0 && v < 24 * 60;

/** Checks each portable value; anything malformed is skipped, so the local default stays. */
const CHECKS: Record<PortableKey, (v: unknown) => boolean> = {
  reminderMinutes: (v) => v === null || isMinuteOfDay(v),
  quietStartMin: isMinuteOfDay,
  quietEndMin: isMinuteOfDay,
  maxPerDay: (v) => isNum(v) && v >= 0 && v <= 10,
  types: (v) =>
    !!v && typeof v === 'object' && ['reminder', 'atRisk', 'recovery', 'reengage'].every((k) => typeof (v as Record<string, unknown>)[k] === 'boolean'),
  nudgesEnabled: (v) => typeof v === 'boolean',
  nudgesOff: (v) => Array.isArray(v) && v.every((x) => typeof x === 'string'),
  reelDailyLimit: (v) => isNum(v) && v >= 0,
  screenTimeDailyLimit: (v) => isNum(v) && v >= 0,
  brainrotLimitMin: isMinutesOrNull,
  longSessionMin: isMinutesOrNull,
  lateNightMin: isMinutesOrNull,
  inBedMin: isMinutesOrNull,
  winddownMin: isMinutesOrNull,
  lyingDayMin: isMinutesOrNull,
  limitsByUser: (v) => Array.isArray(v) && v.every((x) => typeof x === 'string' && (LIMIT_KEYS as string[]).includes(x)),
  faithVerse: (v) => typeof v === 'boolean',
  planLimits: (v) =>
    v === null ||
    (!!v && typeof v === 'object' && Object.entries(v).every(([k, n]) => (LIMIT_KEYS as string[]).includes(k) && isNum(n))),
};

/** Settings to write on this phone from a stored profile row. Only valid values are returned. */
export function settingsFromProfile(row: unknown): { settings: Partial<Settings>; onboardingDone: boolean } {
  const r = (row ?? {}) as Record<string, unknown>;
  const out: Partial<Settings> = {};
  if (Array.isArray(r.goals)) {
    const goals = r.goals.filter((g): g is Behavior => (GOALS as string[]).includes(g as string));
    if (goals.length > 0) out.goals = goals;
  }
  if (typeof r.language === 'string' && r.language.length > 0) out.language = r.language;
  if (r.baseline && typeof r.baseline === 'object' && typeof (r.baseline as BaselineAnswers).capturedAt === 'string') {
    out.baseline = r.baseline as BaselineAnswers;
  }
  const portable = (r.settings ?? {}) as Record<string, unknown>;
  for (const key of PORTABLE_KEYS) {
    if (key in portable && CHECKS[key](portable[key])) (out as Record<string, unknown>)[key] = portable[key];
  }
  return { settings: out, onboardingDone: r.onboarding_done === true };
}
