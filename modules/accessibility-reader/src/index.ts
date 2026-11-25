import AccessibilityReaderModule from './AccessibilityReaderModule';
import type {
  ClassifierId,
  ContentApp,
  ContentEvent,
  ModelPackId,
  ModelStatus,
  NativeConfig,
  NudgeType,
  StreakNotification,
} from './AccessibilityReader.types';

export type {
  NativeConfig,
  AppScreenTime,
  AppSettings,
  ContentApp,
  ContentCategory,
  ContentEvent,
  ContentSentiment,
  ContentTone,
  FeedLensFlag,
  TriageGate,
  NudgeLogEntry,
  NudgeType,
  SessionStatus,
  DailyAggregate,
  Diagnostics,
  MascotMood,
  ClassifierId,
  EvalRow,
  ModelPackId,
  ModelState,
  ModelStatus,
  ScrollVelocity,
  StoredItem,
  StreakNotification,
} from './AccessibilityReader.types';
export { FEED_LENS_FLAGS } from './AccessibilityReader.types';

function addListener(eventName: 'onContentEvent', listener: (event: ContentEvent) => void): { remove(): void };
function addListener(eventName: 'onModelProgress', listener: (status: ModelStatus) => void): { remove(): void };
function addListener(
  eventName: 'onNudge',
  listener: (event: { type: NudgeType; minutes: number }) => void
): { remove(): void };
function addListener(eventName: 'onEvalUpdate', listener: (event: Record<string, never>) => void): { remove(): void };
function addListener(
  eventName: 'onContentEvent' | 'onModelProgress' | 'onNudge' | 'onEvalUpdate',
  listener: (arg: never) => void
) {
  return AccessibilityReaderModule.addListener(eventName, listener as never);
}

const AccessibilityReader = {
  isServiceEnabled: () => AccessibilityReaderModule.isServiceEnabled(),
  openAccessibilitySettings: () => AccessibilityReaderModule.openAccessibilitySettings(),
  getAppSettings: () => AccessibilityReaderModule.getAppSettings(),
  setAppEnabled: (app: ContentApp, enabled: boolean) =>
    AccessibilityReaderModule.setAppEnabled(app, enabled),
  setPaused: (paused: boolean) => AccessibilityReaderModule.setPaused(paused),
  getItems: (sinceMs = 0, limit = 50) => AccessibilityReaderModule.getItems(sinceMs, limit),
  getItemCount: () => AccessibilityReaderModule.getItemCount(),
  deleteAllCaptured: () => AccessibilityReaderModule.deleteAllCaptured(),
  getDiagnostics: () => AccessibilityReaderModule.getDiagnostics(),
  isIgnoringBatteryOptimizations: () => AccessibilityReaderModule.isIgnoringBatteryOptimizations(),
  requestIgnoreBatteryOptimizations: () =>
    AccessibilityReaderModule.requestIgnoreBatteryOptimizations(),

  hasUsageAccess: () => AccessibilityReaderModule.hasUsageAccess(),
  getDeviceScreenTime: (day: string) => AccessibilityReaderModule.getDeviceScreenTime(day),
  /** The phone's ringer mode; 'unknown' when it cannot be read. */
  getRingerMode: () => AccessibilityReaderModule.getRingerMode(),
  getSessionStatus: () => AccessibilityReaderModule.getSessionStatus(),
  openUsageAccessSettings: () => AccessibilityReaderModule.openUsageAccessSettings(),
  /** Days as YYYY-MM-DD, inclusive, local time. */
  getDailyAggregates: (fromDay: string, toDay: string) =>
    AccessibilityReaderModule.getDailyAggregates(fromDay, toDay),

  getPackStatus: (pack: ModelPackId) => AccessibilityReaderModule.getPackStatus(pack),
  /** Gemini Nano on the phone only (Lumi's private replies, src/agent/nanoPort.ts). */
  nanoGenerate: (prompt: string, maxTokens: number) => AccessibilityReaderModule.nanoGenerate(prompt, maxTokens),
  nanoAvailable: () => AccessibilityReaderModule.nanoAvailable(),
  downloadPack: (pack: ModelPackId, wifiOnly = true) => AccessibilityReaderModule.downloadPack(pack, wifiOnly),
  pausePack: (pack: ModelPackId) => AccessibilityReaderModule.pausePack(pack),
  deletePack: (pack: ModelPackId) => AccessibilityReaderModule.deletePack(pack),
  /** Deletes every downloaded model. */
  deleteModel: () => AccessibilityReaderModule.deleteModel(),
  getClassifier: () => AccessibilityReaderModule.getClassifier(),
  setClassifier: (id: ClassifierId) => AccessibilityReaderModule.setClassifier(id),

  getEvalRows: (limit = 500) => AccessibilityReaderModule.getEvalRows(limit),
  getEvalPending: () => AccessibilityReaderModule.getEvalPending(),
  clearEvals: () => AccessibilityReaderModule.clearEvals(),
  setConfig: (values: NativeConfig) => AccessibilityReaderModule.setConfig(values),
  getNudges: (sinceMs = 0) => AccessibilityReaderModule.getNudges(sinceMs),

  scheduleStreakNotifications: (items: StreakNotification[]) =>
    AccessibilityReaderModule.scheduleStreakNotifications(items),
  cancelStreakNotifications: () => AccessibilityReaderModule.cancelStreakNotifications(),

  addListener,
};

export default AccessibilityReader;
