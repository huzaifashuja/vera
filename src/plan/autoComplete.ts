import { applyAutoUpdate, getMeasurableActions } from '../db/actions';
import type { Settings } from '../db/settings';
import { atMinutesMs, dayKey } from '../streak/dayKey';
import { decideAuto } from './autoDecision';
import { daysBetween, measureDay } from './dayMetrics';

/**
 * Ticks measurable tasks from the day's data and settles finished days, so the plan agent sees
 * final results. Runs in each app cycle: reached "at least" targets are ticked now; past days are
 * settled with their full-day numbers. Returns how many tasks were ticked.
 */
export async function autoCompleteActions(
  settings: Pick<Settings, 'sources' | 'health'>,
  now = new Date()
): Promise<number> {
  const today = dayKey(now);
  const rows = (await getMeasurableActions()).filter((r) => r.day <= today);
  const byDay = new Map<string, typeof rows>();
  for (const r of rows) byDay.set(r.day, [...(byDay.get(r.day) ?? []), r]);

  let ticked = 0;
  for (const [day, dayRows] of byDay) {
    const measures = await measureDay(day, settings);
    const dayEnd = atMinutesMs(day, 23 * 60 + 59) + 59_000;
    const daysAgo = daysBetween(day, today);
    for (const row of dayRows) {
      const metric = row.metric as keyof typeof measures;
      const update = decideAuto(row, measures[metric] ?? null, now.getTime(), dayEnd, daysAgo);
      if (!update) continue;
      await applyAutoUpdate(row.id, update);
      if (update.doneAt != null) ticked += 1;
    }
  }
  return ticked;
}
