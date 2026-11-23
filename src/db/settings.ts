import { getDb } from './index';
import type { NudgeType } from '../../modules/accessibility-reader';
import type { LimitKey, PlanLimits } from '../plan/limits';
import { config } from '../config';

export type Behavior = 'movement' | 'sleep' | 'nutrition' | 'smoking' | 'screen_time';
export const BEHAVIORS: Behavior[] = ['movement', 'sleep', 'nutrition', 'smoking', 'screen_time'];

export type NotificationTypes = {
  reminder: boolean;
  atRisk: boolean;
  recovery: boolean;
  reengage: boolean;
};

export type DataSources = {
  capture: boolean;
  usage: boolean;
  health: boolean;
};

export type HealthOptIn = {
  steps: boolean;
  sleep: boolean;
  exercise: boolean;
  restingHr: boolean;
};

export type Scale5 = 1 | 2 | 3 | 4 | 5;

/**
 * Self-reported starting point from onboarding. Habit fields exist only for the goals the user
 * picked, and the readiness fields are missing if they skipped that screen.
 * Values are stable ASCII tokens: generate-plan keeps an allowlist that must match them.
 */
export type BaselineAnswers = {
  /** Day key of when the answers were given, so the plan can weigh them less as they age. */
  capturedAt: string;

  screenTimeHours?: '<1' | '1-2' | '2-3' | '3-4' | '4+';
  scrollControl?: Scale5;
  dailySteps?: '<3000' | '3000-4999' | '5000-7499' | '7500-9999' | '10000+' | 'unsure';
  sleepHours?: '<5' | '5-6' | '6-7' | '7-8' | '8+';
  bedtime?: 'before_22' | '22_23' | '23_00' | '00_01' | 'after_01';
  sleepQuality?: 'very_bad' | 'fairly_bad' | 'fairly_good' | 'very_good';
  cigarettesPerDay?: '1-5' | '6-10' | '11-20' | '21-30' | '31+';
  fruitVegServings?: '0' | '1-2' | '3-4' | '5+';

  stage?: 'precontemplation' | 'contemplation' | 'preparation' | 'action' | 'maintenance';
  motivation?: 'identified' | 'intrinsic' | 'introjected' | 'external';
  confidence?: Scale5;
};

export type Settings = {
  goals: Behavior[];
  /** Null until answered, and when the questionnaire is skipped. */
  baseline: BaselineAnswers | null;
  onboardingDone: boolean;
  /** Minutes after midnight, or null to follow the usual time of day. */
  reminderMinutes: number | null;
  quietStartMin: number;
  quietEndMin: number;
  maxPerDay: number;
  types: NotificationTypes;
  modelWifiOnly: boolean;
  sources: DataSources;
  health: HealthOptIn;
  language: string;
  nudgesEnabled: boolean;
  nudgesOff: NudgeType[];
  /** Videos per day across the three apps. 0 means no limit. */
  reelDailyLimit: number;
  /** Minutes per day across the three apps. 0 means no limit. */
  screenTimeDailyLimit: number;
  /** Brainrot minutes per session before the box opens, set by the plan agent. Null: .env default. */
  brainrotLimitMin: number | null;
  /** Minutes in one session before the long-session check-in, from the plan. Null: .env default. */
  longSessionMin: number | null;
  /** Minutes after 23:00 before the late-night check-in, from the plan. Null: .env default. */
  lateNightMin: number | null;
  /** Minutes of short videos in bed before the in-bed check-in, from the plan. Null: research default 10. */
  inBedMin: number | null;
  /** Minutes lying down in the hour before the usual bedtime (when that starts before 21:00), from the plan. Null: default 15. */
  winddownMin: number | null;
  /** Minutes lying down in the day before the sit-up check-in, from the plan. Null: default 30. */
  lyingDayMin: number | null;
  /** Limits the user changed themselves: new plans leave these alone (src/plan/limits.ts). */
  limitsByUser: LimitKey[];
  /** The latest plan's limits, so the user can go back to them. */
  planLimits: PlanLimits | null;
  /** Opt-in daily Quran verse (src/faith). A preference only: saved to the account once answered, never in notifications. */
  faithVerse: boolean;
  /** The first-time tab guide was finished or skipped (src/ui/GuideTour.tsx). Phone-only, never synced. */
  guideSeen: boolean;
};

export const DEFAULT_SETTINGS: Settings = {
  goals: [],
  baseline: null,
  onboardingDone: false,
  reminderMinutes: null,
  quietStartMin: config.quietStartMin,
  quietEndMin: config.quietEndMin,
  maxPerDay: config.maxRemindersPerDay,
  types: { reminder: true, atRisk: true, recovery: true, reengage: true },
  // Kept for saved settings; Android (AICore) now decides how Gemini Nano downloads.
  modelWifiOnly: true,
  sources: { capture: true, usage: true, health: true },
  health: { steps: false, sleep: false, exercise: false, restingHr: false },
  language: 'en',
  nudgesEnabled: config.nudgesEnabled,
  nudgesOff: [],
  reelDailyLimit: config.reelDailyLimit,
  screenTimeDailyLimit: config.screenTimeDailyLimit,
  brainrotLimitMin: null,
  longSessionMin: null,
  lateNightMin: null,
  inBedMin: null,
  winddownMin: null,
  lyingDayMin: null,
  limitsByUser: [],
  planLimits: null,
  faithVerse: false,
  guideSeen: false,
};

export async function kvGet(key: string): Promise<string | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM kv WHERE key = ?', key);
  return row?.value ?? null;
}

export async function kvSet(key: string, value: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('INSERT OR REPLACE INTO kv (key, value) VALUES (?, ?)', key, value);
}

async function kvGetJson<T>(key: string, fallback: T): Promise<T> {
  const raw = await kvGet(key);
  if (raw == null) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export async function loadSettings(): Promise<Settings> {
  const d = DEFAULT_SETTINGS;
  const [
    goals,
    baseline,
    onboardingDone,
    reminderMinutes,
    quietStartMin,
    quietEndMin,
    maxPerDay,
    types,
    modelWifiOnly,
    sources,
    health,
    language,
    nudgesEnabled,
    nudgesOff,
    reelDailyLimit,
    screenTimeDailyLimit,
    brainrotLimitMin,
    longSessionMin,
    lateNightMin,
    inBedMin,
    winddownMin,
    lyingDayMin,
    limitsByUser,
    planLimits,
    faithVerse,
    guideSeen,
  ] = await Promise.all([
    kvGetJson<Behavior[]>('goals', d.goals),
    kvGetJson<BaselineAnswers | null>('baseline', d.baseline),
    kvGetJson<boolean>('onboarding_done', d.onboardingDone),
    kvGetJson<number | null>('reminder_minutes', d.reminderMinutes),
    kvGetJson<number>('quiet_start', d.quietStartMin),
    kvGetJson<number>('quiet_end', d.quietEndMin),
    kvGetJson<number>('max_per_day', d.maxPerDay),
    kvGetJson<NotificationTypes>('notif_types', d.types),
    kvGetJson<boolean>('model_wifi_only', d.modelWifiOnly),
    kvGetJson<DataSources>('data_sources', d.sources),
    kvGetJson<HealthOptIn>('health_opt_in', d.health),
    kvGetJson<string>('language', d.language),
    kvGetJson<boolean>('nudges_enabled', d.nudgesEnabled),
    kvGetJson<NudgeType[]>('nudges_off', d.nudgesOff),
    kvGetJson<number>('reel_daily_limit', d.reelDailyLimit),
    kvGetJson<number>('screen_time_daily_limit', d.screenTimeDailyLimit),
    kvGetJson<number | null>('brainrot_limit_min', d.brainrotLimitMin),
    kvGetJson<number | null>('long_session_min', d.longSessionMin),
    kvGetJson<number | null>('late_night_min', d.lateNightMin),
    kvGetJson<number | null>('in_bed_min', d.inBedMin),
    kvGetJson<number | null>('winddown_min', d.winddownMin),
    kvGetJson<number | null>('lying_day_min', d.lyingDayMin),
    kvGetJson<LimitKey[]>('limits_by_user', d.limitsByUser),
    kvGetJson<PlanLimits | null>('plan_limits', d.planLimits),
    kvGetJson<boolean>('faith_verse', d.faithVerse),
    kvGetJson<boolean>('guide_seen', d.guideSeen),
  ]);
  return {
    goals,
    baseline,
    onboardingDone,
    reminderMinutes,
    quietStartMin,
    quietEndMin,
    maxPerDay,
    types: { ...d.types, ...types },
    modelWifiOnly,
    sources: { ...d.sources, ...sources },
    health: { ...d.health, ...health },
    language,
    nudgesEnabled,
    nudgesOff,
    reelDailyLimit,
    screenTimeDailyLimit,
    brainrotLimitMin,
    longSessionMin,
    lateNightMin,
    inBedMin,
    winddownMin,
    lyingDayMin,
    limitsByUser,
    planLimits,
    faithVerse: faithVerse === true,
    guideSeen: guideSeen === true,
  };
}

const KEYS: { [K in keyof Settings]: string } = {
  goals: 'goals',
  baseline: 'baseline',
  onboardingDone: 'onboarding_done',
  reminderMinutes: 'reminder_minutes',
  quietStartMin: 'quiet_start',
  quietEndMin: 'quiet_end',
  maxPerDay: 'max_per_day',
  types: 'notif_types',
  modelWifiOnly: 'model_wifi_only',
  sources: 'data_sources',
  health: 'health_opt_in',
  language: 'language',
  nudgesEnabled: 'nudges_enabled',
  nudgesOff: 'nudges_off',
  reelDailyLimit: 'reel_daily_limit',
  screenTimeDailyLimit: 'screen_time_daily_limit',
  brainrotLimitMin: 'brainrot_limit_min',
  longSessionMin: 'long_session_min',
  lateNightMin: 'late_night_min',
  inBedMin: 'in_bed_min',
  winddownMin: 'winddown_min',
  lyingDayMin: 'lying_day_min',
  limitsByUser: 'limits_by_user',
  planLimits: 'plan_limits',
  faithVerse: 'faith_verse',
  guideSeen: 'guide_seen',
};

export async function saveSetting<K extends keyof Settings>(key: K, value: Settings[K]): Promise<void> {
  await kvSet(KEYS[key], JSON.stringify(value));
}

/** True when this setting was ever saved on this phone (not just its default). */
export async function hasSetting(key: keyof Settings): Promise<boolean> {
  return (await kvGet(KEYS[key])) != null;
}
