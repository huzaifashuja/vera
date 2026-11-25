import AccessibilityReader, { type DailyAggregate } from '../../../modules/accessibility-reader';
import { getActionsForDay, getCompletedDays } from '../../db/actions';
import type { Settings } from '../../db/settings';
import { rotMinutes } from '../../plan/brainrot';
import { limitValue } from '../../plan/limits';
import { addDays, dayKey } from '../../streak/dayKey';
import { computeStreak } from '../../streak/streakEngine';
import type { UserSnapshot } from '../types';
import { memoryStore } from './store';

/**
 * What the coach knows each turn: numbers and settings only. Daily totals come from the native
 * aggregates (minutes, videos, brainrot minutes); captions, OCR text and titles are never read
 * here. Any reading that fails becomes zero or empty, so Lumi can always answer.
 */

const pad = (n: number) => String(n).padStart(2, '0');
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** Pure part, unit tested: aggregates for the 7 days ending today, newest last. */
export function weekFromAggregates(aggs: DailyAggregate[], today: string): UserSnapshot['week'] {
  const byDay = new Map(aggs.map((a) => [a.day, a]));
  const days: UserSnapshot['week'] = [];
  for (let i = 6; i >= 0; i -= 1) {
    const day = addDays(today, -i);
    const a = byDay.get(day);
    days.push({
      day,
      videoMinutes: a ? Math.round(a.totalTargetMinutes) : 0,
      videos: a?.reels ?? 0,
      brainrotMinutes: Math.round(rotMinutes(a)),
    });
  }
  return days;
}

export async function buildSnapshot(settings: Settings, now: Date = new Date()): Promise<UserSnapshot> {
  const today = dayKey(now);
  const [actions, completed, aggs, facts] = await Promise.all([
    getActionsForDay(today).catch(() => []),
    getCompletedDays().catch(() => [] as string[]),
    AccessibilityReader.getDailyAggregates(addDays(today, -6), today).catch(() => [] as DailyAggregate[]),
    memoryStore.list().catch(() => []),
  ]);
  const { state } = computeStreak(completed, today);
  return {
    localTime: `${pad(now.getHours())}:${pad(now.getMinutes())}`,
    weekday: WEEKDAYS[now.getDay()],
    goals: [...settings.goals],
    streak: { current: state.current, longest: state.longest, freezes: state.freezes },
    today: {
      planned: actions.length,
      done: actions.filter((a) => a.done_at != null).length,
      actions: actions.map((a) => ({ id: a.id, title: a.title, done: a.done_at != null })),
    },
    week: weekFromAggregates(aggs, today),
    limits: {
      brainrotSessionMin: limitValue(settings, 'brainrot_minutes'),
      dailyVideos: limitValue(settings, 'daily_videos'),
      dailyScreenMin: limitValue(settings, 'daily_screen_minutes'),
    },
    memory: facts.map((f) => f.text),
  };
}
