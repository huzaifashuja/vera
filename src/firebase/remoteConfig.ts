import { getApp } from '@react-native-firebase/app';
import { fetchAndActivate, getAll, getRemoteConfig } from '@react-native-firebase/remote-config';

import { config } from '../config';

/**
 * Remote Config: the team can tune check-in limits, the cloud plan model and the Nano option from
 * the Firebase console without a new build. Every key is optional; a key left out (or an
 * empty value) keeps the .env default from src/config.ts. Parameter names in the console:
 *
 *   nudges_enabled, nudge_max_per_day, nudge_cooldown_min,
 *   nudge_low_mood_min, nudge_rage_bait_min, nudge_doom_news_min, nudge_comparison_min,
 *   nudge_distress_videos, nudge_long_session_min, nudge_late_night_min,
 *   model_queue_max, model_frames, nano_preview, gemini_model,
 *   sort_every_videos, sort_max_per_day, sort_notice_min, kb_cloud
 *
 * The brainrot limit is not here: the daily plan sets it per user.
 */
export type RemoteValues = Record<string, string>;

export type RemoteOverrides = {
  nudgesEnabled?: boolean;
  nudgeMaxPerDay?: number;
  nudgeCooldownMin?: number;
  nudgeThresholds?: Record<string, number>;
  modelQueueMax?: number;
  modelFrames?: number;
  nanoPreview?: boolean;
  sortEveryVideos?: number;
  sortMaxPerDay?: number;
  sortNoticeMin?: number;
  geminiModel?: string;
  kbCloud?: boolean;
};

const THRESHOLD_KEYS: Record<string, string> = {
  nudge_low_mood_min: 'low_mood',
  nudge_rage_bait_min: 'rage_bait',
  nudge_doom_news_min: 'doom_news',
  nudge_comparison_min: 'comparison',
  nudge_distress_videos: 'distress',
  nudge_long_session_min: 'long_session',
  nudge_late_night_min: 'late_night',
};

const int = (v: string | undefined, min: number, max: number): number | undefined => {
  if (v == null || v.trim() === '') return undefined;
  const n = Number(v);
  return Number.isInteger(n) && n >= min && n <= max ? n : undefined;
};
const bool = (v: string | undefined): boolean | undefined =>
  v === 'true' || v === '1' ? true : v === 'false' || v === '0' ? false : undefined;

/** Pure: turns the console's string values into checked overrides. Bad values are ignored. */
export function overridesFrom(values: RemoteValues): RemoteOverrides {
  const out: RemoteOverrides = {};
  const enabled = bool(values.nudges_enabled);
  if (enabled != null) out.nudgesEnabled = enabled;
  const maxPerDay = int(values.nudge_max_per_day, 0, 20);
  if (maxPerDay != null) out.nudgeMaxPerDay = maxPerDay;
  const cooldown = int(values.nudge_cooldown_min, 0, 240);
  if (cooldown != null) out.nudgeCooldownMin = cooldown;
  const thresholds: Record<string, number> = {};
  for (const [key, type] of Object.entries(THRESHOLD_KEYS)) {
    const n = int(values[key], 0, 240);
    if (n != null) thresholds[type] = n;
  }
  if (Object.keys(thresholds).length > 0) out.nudgeThresholds = thresholds;
  const queue = int(values.model_queue_max, 0, 30);
  if (queue != null) out.modelQueueMax = queue;
  const frames = int(values.model_frames, 1, 4);
  if (frames != null) out.modelFrames = frames;
  const preview = bool(values.nano_preview);
  if (preview != null) out.nanoPreview = preview;
  const every = int(values.sort_every_videos, 0, 500);
  if (every != null) out.sortEveryVideos = every;
  const perDay = int(values.sort_max_per_day, 0, 20);
  if (perDay != null) out.sortMaxPerDay = perDay;
  const notice = int(values.sort_notice_min, 0, 500);
  if (notice != null) out.sortNoticeMin = notice;
  const model = values.gemini_model?.trim();
  if (model && /^gemini-[a-z0-9.-]+$/.test(model)) out.geminiModel = model;
  const kb = bool(values.kb_cloud);
  if (kb != null) out.kbCloud = kb;
  return out;
}

/**
 * Fetches and applies the console values. Never throws; without Firebase or a connection the
 * .env defaults stay. The cloud plan model override is written into `config` for generatePlan.
 */
export async function loadRemoteConfig(): Promise<RemoteOverrides> {
  if (!config.firebaseConfigured) return {};
  try {
    const rc = getRemoteConfig(getApp());
    rc.settings = { minimumFetchIntervalMillis: __DEV__ ? 0 : 60 * 60 * 1000, fetchTimeoutMillis: 10_000 };
    await fetchAndActivate(rc);
    const values: RemoteValues = {};
    for (const [key, value] of Object.entries(getAll(rc))) values[key] = value.asString();
    const overrides = overridesFrom(values);
    if (overrides.geminiModel) (config as { geminiModel: string }).geminiModel = overrides.geminiModel;
    if (overrides.kbCloud != null) (config as { kbCloud: boolean }).kbCloud = overrides.kbCloud;
    return overrides;
  } catch (e) {
    console.warn(`[firebase] Remote Config not loaded: ${String(e)}`);
    return {};
  }
}
