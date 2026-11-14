import Constants from 'expo-constants';

/**
 * App configuration. Every value comes from the project's single .env file, through
 * app.config.ts `extra`. Change .env, then restart Metro with `npx expo start -c`.
 * Empty Supabase keys mean the app runs fully offline with the starter plan.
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

type ClassifierMode = 'auto' | 'device' | 'computer' | 'rules';
const modes: ClassifierMode[] = ['auto', 'device', 'computer', 'rules'];

export const config = {
  modelUrl: str('modelUrl'),
  gemmaDownloadToken: str('gemmaDownloadToken'),
  smolvlmLmUrl: str('smolvlmLmUrl'),
  smolvlmMmprojUrl: str('smolvlmMmprojUrl'),
  smolvlmLmSha256: str('smolvlmLmSha256'),
  smolvlmMmprojSha256: str('smolvlmMmprojSha256'),
  smolvlmThreads: int('smolvlmThreads', 6),
  smolvlmQuestions: (str('smolvlmQuestions', 'two') === 'six' ? 'six' : 'two') as 'two' | 'six',
  /** SmolVLM2 counts a video as brainrot or AI-made from these P(yes) values. */
  smolvlmBrainrotThreshold: num('smolvlmBrainrotThreshold', 0.35),
  smolvlmAiThreshold: num('smolvlmAiThreshold', 0.45),
  modelWifiOnly: bool('modelWifiOnly', true),
  classifierMode: (modes.find((m) => m === str('classifierMode')) ?? 'auto') as ClassifierMode,
  modelBackend: (str('modelBackend', 'cpu') === 'gpu' ? 'gpu' : 'cpu') as 'cpu' | 'gpu',
  /**
   * Only two labels for now: AI-generated and brainrot (everything else is "other"). Mirrors
   * Labels.FOCUS_TWO_LABELS in the native module; the other check-ins are hidden while true.
   */
  focusTwoLabels: true,
  /** On-device model file and needs (Gemma 3 1B text-only by default). */
  modelFile: str('modelFile', 'gemma-3n-e2b.task'),
  modelVision: bool('modelVision', true),
  modelMinRamGb: Number.parseFloat(str('modelMinRamGb', '5.2')) || 5.2,
  /** Triage before the on-device model (see Triage.kt). */
  watchMinSeconds: num('watchMinSeconds', 1.5),
  modelMinSeconds: num('modelMinSeconds', 1.5),
  modelQueueMax: int('modelQueueMax', 20),
  modelFrames: int('modelFrames', 3),
  computerClassifierUrl: str('computerClassifierUrl'),
  computerClassifierModel: str('computerClassifierModel', 'gemma3:4b'),
  computerSendFrames: bool('computerSendFrames', true),
  supabaseUrl: str('supabaseUrl'),
  supabaseAnonKey: str('supabaseAnonKey'),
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
    return this.supabaseUrl.length > 0 && this.supabaseAnonKey.length > 0;
  },
};
