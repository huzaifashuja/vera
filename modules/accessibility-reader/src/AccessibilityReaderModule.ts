import { NativeModule, requireNativeModule } from 'expo';

import type {
  AccessibilityReaderModuleEvents,
  AppSettings,
  ClassifierId,
  ContentApp,
  DailyAggregate,
  Diagnostics,
  EvalRow,
  ModelPackId,
  ModelStatus,
  NativeConfig,
  NudgeLogEntry,
  SessionStatus,
  StoredItem,
  StreakNotification,
} from './AccessibilityReader.types';

declare class AccessibilityReaderModule extends NativeModule<AccessibilityReaderModuleEvents> {
  isServiceEnabled(): Promise<boolean>;
  openAccessibilitySettings(): void;
  getAppSettings(): Promise<AppSettings>;
  setAppEnabled(app: ContentApp, enabled: boolean): Promise<void>;
  setPaused(paused: boolean): Promise<void>;
  getItems(sinceMs: number, limit: number): Promise<StoredItem[]>;
  getItemCount(): Promise<number>;
  deleteAllCaptured(): Promise<void>;
  getDiagnostics(): Promise<Diagnostics>;
  isIgnoringBatteryOptimizations(): Promise<boolean>;
  requestIgnoreBatteryOptimizations(): void;

  // Screen time + aggregates
  hasUsageAccess(): Promise<boolean>;
  openUsageAccessSettings(): void;
  getDailyAggregates(fromDay: string, toDay: string): Promise<DailyAggregate[]>;
  /** Whole-phone screen time on a local day, in minutes. Null without usage access. */
  getDeviceScreenTime(day: string): Promise<number | null>;
  getRingerMode(): Promise<'silent' | 'vibrate' | 'normal' | 'unknown'>;
  /** The scrolling session right now (a session ends after a 10 minute break). */
  getSessionStatus(): Promise<SessionStatus>;

  // On-device model
  getPackStatus(pack: ModelPackId): Promise<ModelStatus>;
  /** Gemini Nano on the phone only (Lumi's private replies). Rejects when Nano cannot run. */
  nanoGenerate(prompt: string, maxTokens: number): Promise<string>;
  /** True when this phone's Gemini Nano is downloaded and ready. */
  nanoAvailable(): Promise<boolean>;
  downloadPack(pack: ModelPackId, wifiOnly: boolean): Promise<void>;
  pausePack(pack: ModelPackId): Promise<void>;
  deletePack(pack: ModelPackId): Promise<void>;
  deleteModel(): Promise<void>;
  getClassifier(): Promise<ClassifierId>;
  setClassifier(id: ClassifierId): Promise<void>;

  // Evals (temporary)
  getEvalRows(limit: number): Promise<EvalRow[]>;
  getEvalPending(): Promise<number>;
  clearEvals(): Promise<void>;
  setConfig(values: NativeConfig): Promise<void>;

  // Scrolling nudges
  getNudges(sinceMs: number): Promise<NudgeLogEntry[]>;

  // Streak notifications (native, survive kill and reboot)
  scheduleStreakNotifications(items: StreakNotification[]): Promise<void>;
  cancelStreakNotifications(): Promise<void>;
}

export default requireNativeModule<AccessibilityReaderModule>('AccessibilityReader');
