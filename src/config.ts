import Constants from 'expo-constants';

/**
 * App configuration. Every value comes from the project's single .env file, through
 * app.config.ts `extra`. Change .env, then restart Metro with `npx expo start -c`.
 * Without a google-services.json at build time (Firebase not configured) the app runs fully offline with the starter plan.
 */
const extra = (Constants.expoConfig?.extra ?? {}) as Record<string, string | undefined>;

const str = (key: string, fallback = ''): string => extra[key] ?? fallback;
const bool = (key: string, fallback: boolean): boolean => {
  const v = extra[key];
  return v == null || v === '' ? fallback : v === 'true' || v === '1';
};
const int = (key: string, fallback: number): number => {
  const n = Number.parseInt(extra[key] ?? '', 10);
  return Number.isFinite(n) ? n : fallback;
};
/** A decimal number, for settings like 1.5 seconds. */
const num = (key: string, fallback: number): number => {
  const n = Number.parseFloat(extra[key] ?? '');
  return Number.isFinite(n) ? n : fallback;
};
/** "HH:MM" to minutes after midnight. */
const time = (key: string, fallback: number): number => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(extra[key] ?? '');
  return m ? Number(m[1]) * 60 + Number(m[2]) : fallback;
};

export const config = {
  /**
   * Only two labels for now: AI-generated and brainrot (everything else is "other"). Mirrors
   * Labels.FOCUS_TWO_LABELS in the native module; the other check-ins are hidden while true.
   */
  focusTwoLabels: true,
  /** Triage before Gemini Nano on the phone (see Triage.kt). */
  watchMinSeconds: num('watchMinSeconds', 1),
  modelMinSeconds: num('modelMinSeconds', 1),
  modelQueueMax: int('modelQueueMax', 20),
  /** Screenshots per video for the model: at least 1, at most 4 (sent as one 2x2 grid). */
  modelFrames: Math.min(4, Math.max(1, int('modelFrames', 4))),
  /** Gemini Nano 4 (AICore developer preview) when true, the stable Nano when false. */
  nanoPreview: bool('nanoPreview', true),
  /** The sorting screen (SortActivity): checkpoint after this many waiting videos, a few a day. */
  sortEveryVideos: Math.max(0, int('sortEveryVideos', 20)),
  sortMaxPerDay: Math.max(0, int('sortMaxPerDay', 3)),
  /** After a session, the sorting notification when at least this many videos wait. */
  sortNoticeMin: Math.max(0, int('sortNoticeMin', 5)),
  /** True when the build was made with a google-services.json (app.config.ts). */
  firebaseConfigured: bool('firebaseConfigured', false),
  /** Use the App Check debug provider (a sideloaded release build, e.g. for judges). */
  appCheckDebug: bool('appCheckDebug', false),
  /** Debug token registered in the Firebase console. Never commit it. */
  appCheckDebugToken: str('appCheckDebugToken'),
  /** The cloud plan model, through Firebase AI Logic. */
  geminiModel: str('geminiModel', 'gemini-3.5-flash-lite'),
  /** Lumi searches the knowledge base on Firebase (Firestore vector search); off = the on-phone library only. */
  kbCloud: bool('kbCloud', true),
  reminderDefaultMin: time('reminderDefaultTime', 19 * 60),
  atRiskMin: time('atRiskTime', 21 * 60 + 30),
  maxRemindersPerDay: int('maxRemindersPerDay', 2),
  quietStartMin: time('quietHoursStart', 22 * 60),
  quietEndMin: time('quietHoursEnd', 8 * 60),
  nudgesEnabled: bool('nudgesEnabled', true),
  nudgeMaxPerDay: int('nudgeMaxPerDay', 3),
  nudgeCooldownMin: int('nudgeCooldownMin', 20),
  /** Minutes in one scrolling session before each nudge (distress: number of videos). */
  nudgeThresholds: {
    brainrot: int('nudgeBrainrotMin', 10),
    low_mood: int('nudgeLowMoodMin', 5),
    rage_bait: int('nudgeRageBaitMin', 5),
    doom_news: int('nudgeDoomNewsMin', 5),
    comparison: int('nudgeComparisonMin', 5),
    distress: int('nudgeDistressVideos', 2),
    long_session: int('nudgeLongSessionMin', 15),
    late_night: int('nudgeLateNightMin', 5),
  },
  /** Daily video limit default (users change it in Settings). 0 = no limit. */
  reelDailyLimit: int('reelDailyLimit', 50),
  /** Heads-up at this percent of the limit. 0 = no heads-up. */
  reelWarnPercent: int('reelWarnPercent', 80),
  /** Daily screen time limit in minutes (users change it in the Feed tab). 0 = no limit. */
  screenTimeDailyLimit: int('screenTimeDailyLimit', 90),
  /** Network calls give up after this, so a bad connection never hangs the app. */
  requestTimeoutMs: 15_000,
  get cloudConfigured(): boolean {
    return this.firebaseConfigured;
  },
};
