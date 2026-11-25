export type ScrollVelocity = 'fast' | 'slow' | 'unknown';

export type ContentApp = 'tiktok' | 'instagram' | 'youtube';

export type ContentCategory =
  | 'food_nutrition'
  | 'fitness_movement'
  | 'sleep_disrupting_late_night'
  | 'motivational_educational'
  | 'passive_entertainment'
  | 'smoking_vaping'
  | 'other';

/**
 * How a video tends to leave the viewer feeling, separate from its topic. Set by the on-device
 * model (or keyword rules). `distress` is self-harm or eating-disorder content.
 */
export type ContentTone =
  | 'brainrot'
  | 'low_mood'
  | 'distress'
  | 'rage_bait'
  | 'doom_news'
  | 'comparison'
  | 'uplifting'
  | 'neutral';

export type TriageGate =
  | 'glance'
  | 'cache'
  | 'signals'
  | 'model'
  | 'model_failed'
  | 'model_running'
  | 'model_retry'
  | 'rules'
  | 'queued'
  | 'ad'
  | 'not_video'
  | 'rewatch';

/** A scrolling nudge: a tone pattern, a long session, or late-night scrolling. */
export type NudgeType =
  | 'brainrot'
  | 'low_mood'
  | 'distress'
  | 'rage_bait'
  | 'doom_news'
  | 'comparison'
  | 'long_session'
  | 'late_night'
  /** The user's daily video limit: heads-up near it, then once when reached. */
  | 'reel_limit_near'
  | 'reel_limit'
  /** Each further half of the video limit past it. */
  | 'reel_limit_over'
  /** The daily screen time limit: heads-up, reached, and every 30 minutes over. */
  | 'screen_time_near'
  | 'screen_time'
  | 'screen_time_over'
  /** Once a night, after the in-bed limit (default 10) of minutes watched lying down between 21:00 and 06:00 (an estimate). */
  | 'in_bed'
  /** Once an evening, after the wind-down limit (default 15) of minutes lying down in the hour before the usual bedtime, when that hour starts before 21:00. */
  | 'winddown'
  /** Once a session, after the daytime limit (default 30) of minutes lying down outside the night and wind-down hours. */
  | 'lying_day';

/** The open scrolling session, for the live brainrot level. All zero when no session is open. */
export type SessionStatus = { active: boolean; brainrotMinutes: number; sessionMinutes: number; lastVideoAt: number };

export type NudgeLogEntry = { ts: number; type: NudgeType; minutes: number };

/** One reel / short / video, emitted live when the user moves on from it. */
export type ContentEvent = {
  reelId: string;
  app: ContentApp;
  ts: string;
  startTs: number;
  endTs: number;
  dwellMs: number;
  /** Accessibility texts plus OCR texts, de-duplicated. */
  texts: string[];
  ocrTexts: string[];
  frameOcrUsed: boolean;
  frameCount: number;
  behaviorHint: {
    scrollVelocity: ScrollVelocity;
  };
  category: ContentCategory;
  tone: ContentTone;
  /** AI-generated: true, false, or null when unknown. */
  aiGenerated?: boolean | null;
  /** Content signals (native ContentSignals.kt): each true, false, or null when unknown. */
  sentiment?: ContentSentiment | null;
  /** Teaches or informs: how-to, explainer, news, facts. */
  informational?: boolean | null;
  /** An advert or paid promotion: the platform's label, #ad, a paid partnership. */
  isAd?: boolean | null;
  /** Hooks with an exaggerated or withheld promise ("wait for the end"). */
  clickbait?: boolean | null;
  /** Pushes the viewer to buy or spend: discount codes, prices, "link in bio", hauls. */
  shopping?: boolean | null;
  /** Which gate decided: glance, cache, signals, model, rules, queued, ad, not_video, rewatch. */
  triage?: TriageGate;
  confidence: number;
  model: 'rules' | 'gemini-nano' | string;
  /** Optional JPEG thumbnail (base64) for local inspection only */
  thumbBase64?: string | null;
};

/** How a video tends to leave the viewer feeling. */
export type ContentSentiment = 'positive' | 'negative' | 'neutral';

/** The daily flags for the content signals, in the order the feed lens shows them. */
export const FEED_LENS_FLAGS = ['positive', 'negative', 'informational', 'ad', 'clickbait', 'shopping'] as const;
export type FeedLensFlag = (typeof FEED_LENS_FLAGS)[number];

/** A stored item from the native database (no thumbnail; texts are accessibility texts only). */
export type StoredItem = {
  reelId: string;
  app: ContentApp;
  startTs: number;
  endTs: number;
  dwellMs: number;
  texts: string[];
  ocrTexts: string[];
  frameCount: number;
  scrollVelocity: ScrollVelocity;
  category: ContentCategory;
  tone: ContentTone;
  aiGenerated?: boolean | null;
  /** Content signals (native ContentSignals.kt): each true, false, or null when unknown. */
  sentiment?: ContentSentiment | null;
  /** Teaches or informs: how-to, explainer, news, facts. */
  informational?: boolean | null;
  /** An advert or paid promotion: the platform's label, #ad, a paid partnership. */
  isAd?: boolean | null;
  /** Hooks with an exaggerated or withheld promise ("wait for the end"). */
  clickbait?: boolean | null;
  /** Pushes the viewer to buy or spend: discount codes, prices, "link in bio", hauls. */
  shopping?: boolean | null;
  triage?: TriageGate;
  /** Dataset fields: fast signals found, the model's raw answer and how long it took (ms). */
  signals?: string | null;
  modelRaw?: string | null;
  modelMs?: number | null;
  confidence: number;
  model: string;
};

export type AppSettings = {
  paused: boolean;
  apps: Record<ContentApp, boolean>;
};

export type Diagnostics = {
  serviceConnected: boolean;
  sessionApp: ContentApp | null;
  ticking: boolean;
  lastTickAt: number;
  shotsOk: number;
  shotsFailed: number;
  lastErrorCode: number | null;
  lastErrorText: string;
  lastErrorAt: number;
  reelsFlushed: number;
  lastFlushAt: number;
  ignoringBatteryOptimizations: boolean;
};

export type AppScreenTime = {
  minutes: number;
  opens: number;
  /** Minutes used between 23:00 and 05:00. */
  lateNightMinutes: number;
};

/** One local day (YYYY-MM-DD). Screen time comes from Android UsageStats, categories from captured reels. */
export type DailyAggregate = {
  day: string;
  categoryMinutes: Partial<Record<ContentCategory, number>>;
  /** Minutes watched per tone. */
  toneMinutes: Partial<Record<ContentTone, number>>;
  /** Nudges sent that day, per type. */
  nudges: Partial<Record<NudgeType, number>>;
  /** ai_generated and glance (skimmed): minutes and videos that day. */
  /** rot: brainrot or AI-made videos, each counted once (the brainrot level). */
  /** in_bed: videos watched lying down between 21:00 and 06:00, estimated from how the phone was held. */
  /** positive, negative, informational, ad, clickbait, shopping: the content signals (FeedLensFlag). */
  flags?: Partial<Record<'ai_generated' | 'glance' | 'rot' | 'in_bed' | FeedLensFlag, { minutes: number; reels: number }>>;
  screenTime: Partial<Record<ContentApp, AppScreenTime>>;
  totalTargetMinutes: number;
  reels: number;
};

/** 'waiting': connection lost or waiting for Wi-Fi; it resumes by itself (see `error` for the reason). */
export type ModelState =
  | 'absent'
  | 'downloading'
  | 'waiting'
  | 'paused'
  | 'ready'
  | 'error'
  | 'unsupported';

/** Classifier settings, pushed to native from the .env-backed app config. */
export type NativeConfig = {
  /** Gemini Nano 4 (AICore developer preview, the default) or the stable Nano. */
  nanoPreview?: boolean;
  /** The sorting screen: checkpoint after this many waiting videos (0 = never), at most sortMaxPerDay a day. */
  sortEveryVideos?: number;
  sortMaxPerDay?: number;
  /** After a session, the sorting notification when at least this many videos wait (0 = never). */
  sortNoticeMin?: number;
  /** Triage: skimmed below this many seconds (never sent to the model). */
  watchMinSeconds?: number;
  /** Only videos watched at least this long, with no clear signal, go to the model. */
  modelMinSeconds?: number;
  /** Videos waiting for the model at once. */
  modelQueueMax?: number;
  /** Screenshots per model call (0 = text only). */
  modelFrames?: number;

  /** Scrolling nudges (defaults from .env NUDGE_*). */
  nudgesEnabled?: boolean;
  nudgeMaxPerDay?: number;
  nudgeCooldownMin?: number;
  /** Minutes in one session before each nudge (distress: number of videos). 0 turns a type off. */
  nudgeThresholds?: Partial<Record<NudgeType, number>>;
  /** Types the user switched off in Settings. */
  nudgesOff?: NudgeType[];
  /** Videos per day across the three apps. 0 = no limit. */
  reelDailyLimit?: number;
  /** Heads-up at this percent of the limit. 0 = none. */
  reelWarnPercent?: number;
  /** Minutes per day across the three apps. 0 = no limit. */
  screenTimeDailyLimit?: number;
  /**
   * The usual bedtime in minutes after midnight (Health Connect average, else the setup answer),
   * for the wind-down check-in. -1: unknown, no wind-down window. Never leaves the phone.
   */
  bedtimeMin?: number;

  /** The user chose the daily Quran verse (src/faith). Off: the brainrot box is unchanged. */
  faithVerse?: boolean;
  /** The verse line for the brainrot box: the English, a newline, then the reference. */
  faithVerseLine?: string;
};

export type ModelPackId = 'nano';
export type ClassifierId = ModelPackId | 'rules';

export type ModelStatus = {
  pack: ModelPackId;
  state: ModelState;
  bytes: number;
  total: number;
  error: string | null;
  /** Unused since Gemini Nano (AICore decides which phones can run it); always 0. */
  ramGb: number;
};

/**
 * Lumi's pose on a notification. Native shows drawable mascot_<mood> (cut by
 * scripts/make-poses.mjs, close-ups; 'calm' is basic happy) and falls back to the default mascot.
 */
export type MascotMood = 'calm' | 'happy' | 'sleepy' | 'celebrate' | 'proud';

export type StreakNotification = {
  /** Stable id, e.g. "reminder-2026-11-06". */
  id: string;
  /** Epoch ms. Past times are skipped. */
  atMs: number;
  title: string;
  body: string;
  mascotMood?: MascotMood;
};

/** One video processed by the selected classifier. Temporary, for the Evals screen. */
export type EvalRow = {
  id: number;
  app: ContentApp;
  startTs: number;
  dwellMs: number;
  classifier: ClassifierId;
  model: string;
  backend: string | null;
  frames: number;
  gate: string;
  brainrot: boolean | null;
  ai: boolean | null;
  pBrainrot: number | null;
  pAi: number | null;
  raw: string | null;
  queuedMs: number | null;
  loadMs: number | null;
  encodeMs: number | null;
  inferenceMs: number | null;
  totalMs: number | null;
  caption: string;
};

export type AccessibilityReaderModuleEvents = {
  onContentEvent: (event: ContentEvent) => void;
  onModelProgress: (status: ModelStatus) => void;
  onNudge: (event: { type: NudgeType; minutes: number }) => void;
  onEvalUpdate: (event: Record<string, never>) => void;
};
