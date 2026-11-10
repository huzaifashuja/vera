import AccessibilityReader from '../../modules/accessibility-reader';
import { getDailyHealth } from '../db/health';
import type { Settings } from '../db/settings';
import type { Metric } from './targets';

export type DayMeasures = Record<Metric, number | null>;

/**
 * One day's numbers for measurable tasks. A value is null when its data source is switched off
 * or its permission is missing, so the task is never judged on a reading of zero.
 */
export async function measureDay(day: string, settings: Pick<Settings, 'sources' | 'health'>): Promise<DayMeasures> {
  const out: DayMeasures = { steps: null, short_video_minutes: null, screen_time_minutes: null };
  if (settings.sources.health && settings.health.steps) {
    try {
      const [row] = await getDailyHealth(day, day);
      out.steps = row?.steps ?? null;
    } catch {
      // Health data not synced yet.
    }
  }
  if (settings.sources.usage) {
    try {
      if (await AccessibilityReader.hasUsageAccess()) {
        const [agg] = await AccessibilityReader.getDailyAggregates(day, day);
        out.short_video_minutes = agg ? Math.round(agg.totalTargetMinutes) : null;
        const device = await AccessibilityReader.getDeviceScreenTime(day);
        out.screen_time_minutes = device != null ? Math.round(device) : null;
      }
    } catch {
      // Usage stats unavailable.
    }
  }
  return out;
}

/** Whole days between two local day keys (b minus a). */
export function daysBetween(a: string, b: string): number {
  const toUtc = (k: string) => {
    const [y, m, d] = k.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((toUtc(b) - toUtc(a)) / 86_400_000);
}
