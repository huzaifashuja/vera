import AccessibilityReader, { type DailyAggregate } from '../../modules/accessibility-reader';
import { recentBreaks } from '../db/breaks';
import type { Settings } from '../db/settings';
import { rotMinutes } from '../plan/brainrot';
import { limitValue } from '../plan/limits';
import { dayKey } from '../streak/dayKey';
import type { BreakContext } from './engine';

/**
 * Everything the break engine needs, read from the phone: the open scrolling session, today's
 * totals, the user's limits and goals, and their break history. Any reading that fails becomes
 * zero or null, so a break can always be offered.
 */
export async function loadBreakContext(settings: Settings, now = new Date()): Promise<BreakContext> {
  const today = dayKey(now);
  const [session, aggs, history] = await Promise.all([
    AccessibilityReader.getSessionStatus().catch(() => null),
    AccessibilityReader.getDailyAggregates(today, today).catch(() => [] as DailyAggregate[]),
    recentBreaks().catch(() => []),
  ]);
  const agg = aggs.find((a) => a.day === today);
  return {
    now: now.getTime(),
    hour: now.getHours(),
    sessionRotMin: session?.active ? session.brainrotMinutes : 0,
    sessionMin: session?.active ? session.sessionMinutes : 0,
    rotLimit: limitValue(settings, 'brainrot_minutes'),
    todayRotMin: rotMinutes(agg),
    todayVideos: agg?.reels ?? 0,
    videoLimit: limitValue(settings, 'daily_videos'),
    todayScreenMin: agg ? Math.round(agg.totalTargetMinutes) : null,
    screenLimit: limitValue(settings, 'daily_screen_minutes'),
    goals: settings.goals,
    history,
  };
}
