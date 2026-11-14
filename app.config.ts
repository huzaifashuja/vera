import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * Reads .env directly. Expo CLI loads it for Metro, but the Gradle step that embeds this config
 * in the APK runs plain Node, which does not, so without this the build ships empty values.
 * Only the APP SETTINGS group of .env goes into `extra` (shipped in the app). Secrets such as
 * GEMINI_API_KEY and HF_TOKEN are deliberately never read here. GEMMA_DOWNLOAD_TOKEN is the one
 * exception: it is readable by anyone holding the APK, so it is for private test builds only.
 */
function readDotEnv(): Record<string, string> {
  const file = join(__dirname, '.env');
  if (!existsSync(file)) return {};
  const out: Record<string, string> = {};
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (m) out[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
  return out;
}
const fileEnv = readDotEnv();
const env = (key: string, fallback = ''): string => process.env[key] || fileEnv[key] || fallback;

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...(config as ExpoConfig),
  extra: {
    ...config.extra,
    modelUrl: env('MODEL_URL', 'http://localhost:8000/gemma-3n-e2b.task'),
    gemmaDownloadToken: env('GEMMA_DOWNLOAD_TOKEN'),
    smolvlmLmUrl: env('SMOLVLM_LM_URL'),
    smolvlmMmprojUrl: env('SMOLVLM_MMPROJ_URL'),
    smolvlmLmSha256: env('SMOLVLM_LM_SHA256'),
    smolvlmMmprojSha256: env('SMOLVLM_MMPROJ_SHA256'),
    smolvlmThreads: env('SMOLVLM_THREADS', '6'),
    smolvlmQuestions: env('SMOLVLM_QUESTIONS', 'two'),
    smolvlmBrainrotThreshold: env('SMOLVLM_BRAINROT_THRESHOLD', '0.35'),
    smolvlmAiThreshold: env('SMOLVLM_AI_THRESHOLD', '0.45'),
    modelWifiOnly: env('MODEL_WIFI_ONLY', 'true'),
    classifierMode: env('CLASSIFIER_MODE', 'auto'),
    modelBackend: env('MODEL_BACKEND', 'cpu'),
    modelFile: env('MODEL_FILE', 'gemma-3n-e2b.task'),
    modelVision: env('MODEL_VISION', 'true'),
    modelMinRamGb: env('MODEL_MIN_RAM_GB', '5.2'),
    watchMinSeconds: env('WATCH_MIN_SECONDS', '1.5'),
    modelMinSeconds: env('MODEL_MIN_SECONDS', '1.5'),
    modelQueueMax: env('MODEL_QUEUE_MAX', '20'),
    modelFrames: env('MODEL_FRAMES', '3'),
    computerClassifierUrl: env('COMPUTER_CLASSIFIER_URL'),
    computerClassifierModel: env('COMPUTER_CLASSIFIER_MODEL', 'gemma3:4b'),
    computerSendFrames: env('COMPUTER_SEND_FRAMES', 'true'),
    supabaseUrl: env('SUPABASE_URL'),
    supabaseAnonKey: env('SUPABASE_ANON_KEY'),
    reminderDefaultTime: env('REMINDER_DEFAULT_TIME', '19:00'),
    atRiskTime: env('AT_RISK_TIME', '21:30'),
    maxRemindersPerDay: env('MAX_REMINDERS_PER_DAY', '2'),
    quietHoursStart: env('QUIET_HOURS_START', '22:00'),
    quietHoursEnd: env('QUIET_HOURS_END', '08:00'),
    nudgesEnabled: env('NUDGES_ENABLED', 'true'),
    nudgeMaxPerDay: env('NUDGE_MAX_PER_DAY', '3'),
    nudgeCooldownMin: env('NUDGE_COOLDOWN_MIN', '20'),
    nudgeBrainrotMin: env('NUDGE_BRAINROT_MIN', '10'),
    nudgeLowMoodMin: env('NUDGE_LOW_MOOD_MIN', '5'),
    nudgeRageBaitMin: env('NUDGE_RAGE_BAIT_MIN', '5'),
    nudgeDoomNewsMin: env('NUDGE_DOOM_NEWS_MIN', '5'),
    nudgeComparisonMin: env('NUDGE_COMPARISON_MIN', '5'),
    nudgeDistressVideos: env('NUDGE_DISTRESS_VIDEOS', '2'),
    nudgeLongSessionMin: env('NUDGE_LONG_SESSION_MIN', '15'),
    nudgeLateNightMin: env('NUDGE_LATE_NIGHT_MIN', '5'),
    reelDailyLimit: env('REEL_DAILY_LIMIT', '50'),
    reelWarnPercent: env('REEL_WARN_PERCENT', '80'),
    screenTimeDailyLimit: env('SCREEN_TIME_DAILY_LIMIT_MIN', '90'),
  },
});
