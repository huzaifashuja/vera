import {
  aggregateRecord,
  getGrantedPermissions,
  getSdkStatus,
  initialize,
  openHealthConnectSettings,
  readRecords,
  requestPermission,
  SdkAvailabilityStatus,
} from 'react-native-health-connect';

import { upsertDailyHealth, type DailyHealth } from '../db/health';
import type { HealthOptIn } from '../db/settings';
import { addDays, dayKey, startOfDayMs } from '../streak/dayKey';

/**
 * Health Connect, read only. Each data type is opt-in and asked for on its own.
 * Raw records are aggregated on this phone into one row per day in daily_health.
 */

export type HealthAvailability = 'available' | 'update_required' | 'unavailable';

export type HealthType = keyof HealthOptIn;

const RECORD_FOR: Record<HealthType, 'Steps' | 'SleepSession' | 'ExerciseSession' | 'RestingHeartRate'> = {
  steps: 'Steps',
  sleep: 'SleepSession',
  exercise: 'ExerciseSession',
  restingHr: 'RestingHeartRate',
};

export const HEALTH_TYPES: HealthType[] = ['steps', 'sleep', 'exercise', 'restingHr'];

export async function getAvailability(): Promise<HealthAvailability> {
  try {
    const status = await getSdkStatus();
    if (status === SdkAvailabilityStatus.SDK_AVAILABLE) return 'available';
    if (status === SdkAvailabilityStatus.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED) return 'update_required';
    return 'unavailable';
  } catch {
    return 'unavailable';
  }
}

let initialized = false;
async function ensureInit(): Promise<boolean> {
  if (initialized) return true;
  try {
    initialized = await initialize();
  } catch {
    initialized = false;
  }
  return initialized;
}

/** Which types the user has already allowed in Health Connect. */
export async function getGrantedTypes(): Promise<HealthOptIn> {
  const none: HealthOptIn = { steps: false, sleep: false, exercise: false, restingHr: false };
  if (!(await ensureInit())) return none;
  try {
    const granted = await getGrantedPermissions();
    const has = (rec: string) => granted.some((g) => g.recordType === rec && g.accessType === 'read');
    return {
      steps: has('Steps'),
      sleep: has('SleepSession'),
      exercise: has('ExerciseSession'),
      restingHr: has('RestingHeartRate'),
    };
  } catch {
    return none;
  }
}

export type PermissionOutcome = 'granted' | 'denied' | 'unavailable' | 'update_required';

/** Asks for read access to exactly the chosen types (only when the user opted in). */
export async function requestTypes(types: HealthType[]): Promise<{ outcome: PermissionOutcome; granted: HealthOptIn }> {
  const availability = await getAvailability();
  const none: HealthOptIn = { steps: false, sleep: false, exercise: false, restingHr: false };
  if (availability !== 'available') return { outcome: availability, granted: none };
  if (!(await ensureInit())) return { outcome: 'unavailable', granted: none };
  try {
    await requestPermission(types.map((tp) => ({ accessType: 'read' as const, recordType: RECORD_FOR[tp] })));
  } catch {
    // The user closed the dialog or the delegate was not ready; the granted check below decides.
  }
  const granted = await getGrantedTypes();
  const any = types.some((tp) => granted[tp]);
  return { outcome: any ? 'granted' : 'denied', granted };
}

export function openHealthSettings(): void {
  try {
    openHealthConnectSettings();
  } catch {
    // Not installed; nothing to open.
  }
}

const iso = (ms: number) => new Date(ms).toISOString();

/** True when Health Connect holds at least one step record between the two times. */
async function hasStepRecords(startMs: number, endMs: number): Promise<boolean> {
  const res = await readRecords('Steps', {
    timeRangeFilter: { operator: 'between', startTime: iso(startMs), endTime: iso(endMs) },
    pageSize: 1,
  });
  return res.records.length > 0;
}

/** Days without step data before "no app is sharing steps" is shown. */
const SHARING_DAYS = 3;

/**
 * Whether any app (Samsung Health, Google Fit, the phone itself) has shared steps with Health
 * Connect in the last three days. Sukoon can only read steps another app has written there; Samsung
 * Health writes them only once it is allowed to in Health Connect. Null when this cannot be known:
 * Health Connect missing, or step access not given to Sukoon.
 */
export async function stepsShared(now = new Date()): Promise<boolean | null> {
  try {
    if ((await getAvailability()) !== 'available' || !(await ensureInit())) return null;
    if (!(await getGrantedTypes()).steps) return null;
    return await hasStepRecords(now.getTime() - SHARING_DAYS * 86400000, now.getTime());
  } catch {
    return null;
  }
}
const SLEEPING_STAGES = new Set([2, 4, 5, 6]); // sleeping, light, deep, REM

type Interval = { startTime: string; endTime: string };

function minutesBetween(a: string, b: string): number {
  return Math.max(0, Math.round((new Date(b).getTime() - new Date(a).getTime()) / 60000));
}

async function readAll<T>(read: (pageToken?: string) => Promise<{ records: T[]; pageToken?: string }>): Promise<T[]> {
  const all: T[] = [];
  let token: string | undefined;
  for (let i = 0; i < 20; i += 1) {
    const page = await read(token);
    all.push(...page.records);
    if (!page.pageToken || page.records.length === 0) break;
    token = page.pageToken;
  }
  return all;
}

/**
 * Reads the last `days` days for the allowed types and writes daily_health rows.
 * Returns the rows written. Types that are not allowed stay null.
 */
export async function syncHealth(allowed: HealthOptIn, days = 14, now = new Date()): Promise<DailyHealth[]> {
  if ((await getAvailability()) !== 'available' || !(await ensureInit())) return [];
  const granted = await getGrantedTypes();
  const use = {
    steps: allowed.steps && granted.steps,
    sleep: allowed.sleep && granted.sleep,
    exercise: allowed.exercise && granted.exercise,
    restingHr: allowed.restingHr && granted.restingHr,
  };
  if (!use.steps && !use.sleep && !use.exercise && !use.restingHr) return [];

  const today = dayKey(now);
  const dayList = Array.from({ length: days }, (_, i) => addDays(today, -(days - 1 - i)));
  const rows = new Map<string, DailyHealth>(
    dayList.map((day) => [
      day,
      { day, steps: null, sleep_start: null, sleep_end: null, sleep_min: null, active_min: null, resting_hr: null },
    ])
  );
  const rangeStart = startOfDayMs(dayList[0]);
  const rangeEnd = now.getTime();
  const timeRangeFilter = { operator: 'between' as const, startTime: iso(rangeStart), endTime: iso(rangeEnd) };

  if (use.steps) {
    for (const day of dayList) {
      try {
        const res = await aggregateRecord({
          recordType: 'Steps',
          timeRangeFilter: {
            operator: 'between',
            startTime: iso(startOfDayMs(day)),
            endTime: iso(Math.min(startOfDayMs(addDays(day, 1)), rangeEnd)),
          },
        });
        const row = rows.get(day);
        if (!row) continue;
        const total = Math.round(res.COUNT_TOTAL ?? 0);
        // Zero from the aggregate can mean nothing was recorded at all (no app shares steps):
        // that day has no reading rather than a made-up 0.
        const end = Math.min(startOfDayMs(addDays(day, 1)), rangeEnd);
        row.steps = total > 0 || (await hasStepRecords(startOfDayMs(day), end)) ? total : null;
      } catch {
        // Leave the day empty.
      }
    }
  }

  if (use.sleep) {
    try {
      // Sleep belongs to the day you wake up. Read from the evening before the first day.
      const sleepFilter = { operator: 'between' as const, startTime: iso(rangeStart - 12 * 3600000), endTime: iso(rangeEnd) };
      const sessions = await readAll((pageToken) =>
        readRecords('SleepSession', { timeRangeFilter: sleepFilter, pageSize: 500, pageToken })
      );
      const best = new Map<string, { start: string; end: string; minutes: number }>();
      for (const s of sessions) {
        const wakeDay = dayKey(new Date(s.endTime));
        if (!rows.has(wakeDay)) continue;
        let minutes = minutesBetween(s.startTime, s.endTime);
        if (s.stages && s.stages.length > 0) {
          const asleep = s.stages
            .filter((st) => SLEEPING_STAGES.has(st.stage))
            .reduce((sum, st) => sum + minutesBetween(st.startTime, st.endTime), 0);
          if (asleep > 0) minutes = asleep;
        }
        const prev = best.get(wakeDay);
        if (!prev || minutes > prev.minutes) best.set(wakeDay, { start: s.startTime, end: s.endTime, minutes });
      }
      for (const [day, b] of best) {
        const row = rows.get(day);
        if (!row) continue;
        row.sleep_start = new Date(b.start).getTime();
        row.sleep_end = new Date(b.end).getTime();
        row.sleep_min = b.minutes;
      }
    } catch {
      // Leave sleep empty.
    }
  }

  if (use.exercise) {
    try {
      const sessions = await readAll<Interval>((pageToken) =>
        readRecords('ExerciseSession', { timeRangeFilter, pageSize: 500, pageToken })
      );
      for (const s of sessions) {
        const row = rows.get(dayKey(new Date(s.startTime)));
        if (!row) continue;
        row.active_min = (row.active_min ?? 0) + minutesBetween(s.startTime, s.endTime);
      }
      // A day with access but no sessions is a real zero.
      for (const row of rows.values()) if (row.active_min == null) row.active_min = 0;
    } catch {
      // Leave exercise empty.
    }
  }

  if (use.restingHr) {
    try {
      const samples = await readAll((pageToken) =>
        readRecords('RestingHeartRate', { timeRangeFilter, pageSize: 500, pageToken })
      );
      const sums = new Map<string, { sum: number; n: number }>();
      for (const s of samples) {
        const day = dayKey(new Date(s.time));
        const cur = sums.get(day) ?? { sum: 0, n: 0 };
        cur.sum += s.beatsPerMinute;
        cur.n += 1;
        sums.set(day, cur);
      }
      for (const [day, v] of sums) {
        const row = rows.get(day);
        if (row && v.n > 0) row.resting_hr = Math.round(v.sum / v.n);
      }
    } catch {
      // Leave heart rate empty.
    }
  }

  const list = [...rows.values()];
  await upsertDailyHealth(list);
  return list;
}
