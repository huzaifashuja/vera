import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState as RNAppState } from 'react-native';

import { config } from '../config';
import AccessibilityReader from '../../modules/accessibility-reader';
import { syncHealth } from '../health';
import { pushRecentActions } from '../sync/actions';
import { pushRecentBreaks } from '../sync/breaks';
import { DEFAULT_SETTINGS, loadSettings, saveSetting, type Settings } from '../db/settings';
import { effectiveNudgesOff } from '../agent/tools/snooze';
import { getDailyHealth } from '../db/health';
import { recomputeStreak } from '../db/streak';
import { boxLine } from '../faith/pick';
import { autoCompleteActions } from '../plan/autoComplete';
import { usualBedtimeMin } from '../plan/bedtime';
import { clampBrainrotLimit } from '../plan/brainrot';
import { applyPlanLimits, limitValue } from '../plan/limits';
import { addDays, dayKey, minutesOfDay } from '../streak/dayKey';
import { rescheduleNotifications } from '../streak/notifications';
import { pushProfile } from '../sync/profile';
import { PROFILE_KEYS } from '../sync/profileMap';
import { ensureTodayActions, syncAndPlan, type SyncResult } from '../sync';

type AppContextValue = {
  settings: Settings;
  /** Reloads settings from the database. */
  reloadSettings: () => Promise<Settings>;
  /** Saves one setting, updates state and reschedules notifications. */
  update: <K extends keyof Settings>(key: K, value: Settings[K]) => Promise<void>;
  /** Increments after any data change so screens can reload. */
  dataVersion: number;
  bumpData: () => void;
  /** Health read, cloud sync, plan, streak and notifications. Safe to call on every foreground. */
  /** One sync cycle. [force] asks for today's plan even while waiting after a busy Gemini (pull to refresh). */
  runCycle: (opts?: { force?: boolean }) => Promise<SyncResult | null>;
  lastSync: SyncResult | null;
};

/**
 * The usual bedtime for the wind-down check-in: the average Health Connect sleep start of the past
 * two weeks, else the setup answer, else none (-1). Stays on the phone (src/plan/bedtime.ts).
 */
async function bedtimeForNative(s: Settings): Promise<number> {
  let starts: number[] = [];
  try {
    const today = dayKey(new Date());
    const rows = await getDailyHealth(addDays(today, -14), today);
    starts = rows.filter((r) => r.sleep_start != null).map((r) => minutesOfDay(r.sleep_start as number));
  } catch {
    // No health data yet; the setup answer is used.
  }
  return usualBedtimeMin(starts, s.baseline) ?? -1;
}

function pushNudgeConfig(s: Settings) {
  try {
    // A check-in snooze from Lumi (src/agent/tools/snooze.ts) adds to the off list until it ends,
    // and every push after that (launch, each foreground) brings the check-ins back.
    void Promise.all([bedtimeForNative(s), effectiveNudgesOff(s)]).then(([bedtimeMin, nudgesOff]) =>
      AccessibilityReader.setConfig({
        nudgesEnabled: s.nudgesEnabled,
        nudgesOff,
        reelDailyLimit: s.reelDailyLimit,
        reelWarnPercent: config.reelWarnPercent,
        screenTimeDailyLimit: s.screenTimeDailyLimit,
        nudgeThresholds: {
          brainrot: limitValue(s, 'brainrot_minutes'),
          long_session: limitValue(s, 'long_session_minutes'),
          late_night: limitValue(s, 'late_night_minutes'),
          in_bed: limitValue(s, 'in_bed_minutes'),
          winddown: limitValue(s, 'winddown_minutes'),
          lying_day: limitValue(s, 'lying_day_minutes'),
        },
        // Minutes after midnight, -1 when unknown (then there is no wind-down window).
        bedtimeMin,
        // Opt-in verse line for the brainrot box (src/faith). Empty when off, so the box is unchanged.
        faithVerse: s.faithVerse,
        faithVerseLine: s.faithVerse ? boxLine() : '',
      }),
    ).catch(() => {});
  } catch {
    // The native module may not be available yet.
  }
}

const Ctx = createContext<AppContextValue | null>(null);

export function AppStateProvider({ initial, children }: { initial: Settings; children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(initial ?? DEFAULT_SETTINGS);
  const [dataVersion, setDataVersion] = useState(0);
  const [lastSync, setLastSync] = useState<SyncResult | null>(null);
  const running = useRef(false);
  const profileTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    pushNudgeConfig(initial ?? DEFAULT_SETTINGS);
  }, [initial]);

  const bumpData = useCallback(() => setDataVersion((v) => v + 1), []);

  // Live numbers: refresh screens when the app comes back to the front (for example after
  // scrolling Instagram) and whenever the service finishes a video or sends a check-in while
  // the app is open. Video events come in bursts, so they are batched to one refresh a second.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const soon = () => {
      if (timer) return;
      timer = setTimeout(() => {
        timer = null;
        bumpData();
      }, 1000);
    };
    const appSub = RNAppState.addEventListener('change', (state) => {
      if (state === 'active') bumpData();
    });
    const contentSub = AccessibilityReader.addListener('onContentEvent', soon);
    const nudgeSub = AccessibilityReader.addListener('onNudge', soon);
    return () => {
      if (timer) clearTimeout(timer);
      appSub.remove();
      contentSub.remove();
      nudgeSub.remove();
    };
  }, [bumpData]);

  const reloadSettings = useCallback(async () => {
    const s = await loadSettings();
    setSettings(s);
    return s;
  }, []);

  const update = useCallback(async <K extends keyof Settings>(key: K, value: Settings[K]) => {
    await saveSetting(key, value);
    setSettings((prev) => {
      const next = { ...prev, [key]: value };
      if (
        key === 'nudgesEnabled' ||
        key === 'nudgesOff' ||
        key === 'reelDailyLimit' ||
        key === 'screenTimeDailyLimit' ||
        key === 'brainrotLimitMin' ||
        key === 'longSessionMin' ||
        key === 'lateNightMin' ||
        key === 'inBedMin' ||
        key === 'winddownMin' ||
        key === 'lyingDayMin' ||
        key === 'baseline' ||
        key === 'faithVerse'
      )
        pushNudgeConfig(next);
      return next;
    });
    void rescheduleNotifications();
    // Goals, answers and portable settings follow the account to a new phone (src/sync/profile.ts).
    if (PROFILE_KEYS.includes(key)) {
      if (profileTimer.current) clearTimeout(profileTimer.current);
      profileTimer.current = setTimeout(() => void pushProfile(), 1500);
    }
  }, []);

  const runCycle = useCallback(async ({ force = false }: { force?: boolean } = {}) => {
    if (running.current) return null;
    running.current = true;
    try {
      const s = await loadSettings();
      setSettings(s);
      if (!s.onboardingDone) return null;
      const anyHealth = s.health.steps || s.health.sleep || s.health.exercise || s.health.restingHr;
      if (s.sources.health && anyHealth) {
        try {
          await syncHealth(s.health);
        } catch {
          // Health is optional; carry on.
        }
      }
      // Settle measurable tasks from the day's data before anything reaches the plan agent.
      try {
        await autoCompleteActions(s);
      } catch {
        // Auto-completion is optional; carry on.
      }
      await ensureTodayActions();
      const result = await syncAndPlan(new Date(), { force });
      // The new plan's own measurable tasks can already be met (steps walked this morning).
      try {
        await autoCompleteActions(s);
      } catch {
        // As above.
      }
      // Every check-in limit comes from the plan, except the ones the user set themselves.
      const patch =
        applyPlanLimits(s, result.limits) ??
        (() => {
          // A plan from before the full set of limits: only its brainrot limit.
          const limit = clampBrainrotLimit(result.brainrotLimitMin);
          return limit != null && limit !== s.brainrotLimitMin && !s.limitsByUser.includes('brainrot_minutes')
            ? { brainrotLimitMin: limit }
            : null;
        })();
      // The cycle can take a while (Health Connect, uploads, Gemini), and the user may change a
      // setting meanwhile (finishing the tab guide, a switch in Settings). So the plan's limits go
      // on top of the settings as they are now, never on top of the snapshot `s` from the start,
      // which would undo those changes.
      if (patch) {
        for (const [k, v] of Object.entries(patch)) await saveSetting(k as keyof Settings, v as never);
        setSettings((prev) => ({ ...prev, ...patch }));
      }
      // New sleep data can move the usual bedtime behind the wind-down check-in. Read fresh, for
      // the same reason.
      pushNudgeConfig(await loadSettings());
      await recomputeStreak();
      await rescheduleNotifications();
      // The account's copy of the last days' tasks: new plans, automatic ticks and settled days.
      void pushRecentActions();
      void pushRecentBreaks();
      setLastSync(result);
      setDataVersion((v) => v + 1);
      return result;
    } catch (e) {
      console.warn(`[sync] cycle stopped: ${String(e)}`);
      return null;
    } finally {
      running.current = false;
    }
  }, []);

  const value = useMemo(
    () => ({ settings, reloadSettings, update, dataVersion, bumpData, runCycle, lastSync }),
    [settings, reloadSettings, update, dataVersion, bumpData, runCycle, lastSync],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppContextValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp must be used inside AppStateProvider');
  return v;
}
