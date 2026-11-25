import AccessibilityReader, { type DailyAggregate } from '../../../modules/accessibility-reader';
import { rotMinutes } from '../../plan/brainrot';
import { addDays, dayKey } from '../../streak/dayKey';
import type { ToolCard, ToolDef, ToolResult } from '../types';
import { enumArg } from './args';

export const USAGE_RANGES = ['today', 'week', 'two_weeks'] as const;
export type UsageRange = (typeof USAGE_RANGES)[number];
const RANGE_DAYS: Record<UsageRange, number> = { today: 1, week: 7, two_weeks: 14 };
const RANGE_TITLE: Record<UsageRange, string> = { today: 'Today', week: 'Last 7 days', two_weeks: 'Last 14 days' };

export type UsageDay = { day: string; videoMinutes: number; videos: number; brainrotMinutes: number };
type Totals = { videoMinutes: number; videos: number; brainrotMinutes: number };

/**
 * One day in numbers only. Built field by field from the aggregate, so nothing else in it (and
 * never a caption or on-screen text) can reach the model.
 */
export function usageDay(day: string, agg: DailyAggregate | undefined): UsageDay {
  return {
    day,
    videoMinutes: Math.round(Number(agg?.totalTargetMinutes) || 0),
    videos: Math.round(Number(agg?.reels) || 0),
    brainrotMinutes: Math.round(Number(rotMinutes(agg)) || 0),
  };
}

const sum = (days: UsageDay[]): Totals => ({
  videoMinutes: days.reduce((a, d) => a + d.videoMinutes, 0),
  videos: days.reduce((a, d) => a + d.videos, 0),
  brainrotMinutes: days.reduce((a, d) => a + d.brainrotMinutes, 0),
});

const hasAny = (t: Totals) => t.videoMinutes > 0 || t.videos > 0 || t.brainrotMinutes > 0;

/** Days ending at `last`, oldest first. */
const span = (last: string, n: number) => Array.from({ length: n }, (_, i) => addDays(last, i - (n - 1)));

export const getUsage: ToolDef = {
  name: 'get_usage',
  description:
    "The user's short-video numbers on TikTok, Instagram and YouTube, per day and in total: minutes on these apps, videos watched and brainrot minutes (brainrot or AI-made videos). Also the same totals for the period just before, so you can say more or less than before. range: 'today', 'week' (last 7 days) or 'two_weeks' (last 14 days), each ending today. Use for any question about how much the user scrolled or watched.",
  parameters: {
    type: 'object',
    properties: {
      range: { type: 'string', description: "'today', 'week' or 'two_weeks'.", enum: [...USAGE_RANGES] },
    },
    required: ['range'],
  },
  kind: 'read',
  async run(args, ctx): Promise<ToolResult> {
    const range = enumArg(args, 'range', USAGE_RANGES);
    if (!range.ok) return { ok: false, error: range.error };
    const n = RANGE_DAYS[range.value];
    const today = dayKey(ctx.now);
    const days = span(today, n);
    const prevDays = span(addDays(today, -n), n);
    let aggs: DailyAggregate[];
    try {
      aggs = await AccessibilityReader.getDailyAggregates(prevDays[0], today);
    } catch {
      return { ok: false, error: 'The usage numbers could not be read on this phone right now.' };
    }
    const byDay = new Map(aggs.map((a) => [a.day, a]));
    const current = days.map((d) => usageDay(d, byDay.get(d)));
    const previous = prevDays.map((d) => usageDay(d, byDay.get(d)));
    const totals = sum(current);
    const prevTotals = sum(previous);
    // No change is reported against a period with no data at all (a new user, or tracking was off).
    const prev = hasAny(prevTotals) ? prevTotals : null;
    const change = prev
      ? {
          videoMinutes: totals.videoMinutes - prev.videoMinutes,
          videos: totals.videos - prev.videos,
          brainrotMinutes: totals.brainrotMinutes - prev.brainrotMinutes,
        }
      : null;
    const data = {
      range: range.value,
      from: days[0],
      to: today,
      todayIsPartial: true,
      days: current,
      totals,
      previous: prev,
      change,
      hasData: hasAny(totals),
      tracking: { videos: ctx.settings.sources.capture, screenTime: ctx.settings.sources.usage },
    };

    const cards: ToolCard[] = [];
    if (data.hasData) {
      cards.push({
        type: 'usage',
        title: `${RANGE_TITLE[range.value]}: minutes on short videos`,
        unit: 'min',
        days: current.map((d) => ({ day: d.day, value: d.videoMinutes })),
        note: range.value === 'today' ? 'Today so far' : undefined,
      });
      // Brainrot minutes come from the sorted videos and the total from screen time; the split is
      // only shown when the two agree (without usage access the total can be missing).
      if (totals.videoMinutes > 0 && totals.brainrotMinutes <= totals.videoMinutes) {
        cards.push({
          type: 'split',
          title: `${RANGE_TITLE[range.value]}: brainrot and other minutes`,
          parts: [
            { label: 'Brainrot', value: totals.brainrotMinutes },
            { label: 'Other videos', value: totals.videoMinutes - totals.brainrotMinutes },
          ],
        });
      }
    }
    return { ok: true, data, cards };
  },
};
