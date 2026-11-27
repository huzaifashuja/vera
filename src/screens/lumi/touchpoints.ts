/**
 * Pure helpers for Lumi's touch points around the app (no React, unit tested in
 * __tests__/touchpoints.test.ts): the Lumi route params, the context line on Today, and the
 * questions each touch point offers. Every number shown comes from the screen's own readings;
 * a reading that is missing is left out, never shown as a zero.
 */
import { AGENT_LIMITS, type Entry } from '../../agent/types';
import { t } from '../../i18n';
import { parseEntry } from './present';

export type LumiParams = { entry: Entry; prompt: string | null; focus: boolean };

/**
 * The Lumi route or deep-link params, tolerant of strings (vera://lumi?prompt=...&focus=1).
 * [prompt] is trimmed, its whitespace collapsed and cut to the agent's input limit; empty is null.
 */
export function parseLumiParams(raw: unknown): LumiParams {
  const p = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const text = typeof p.prompt === 'string' ? p.prompt.replace(/\s+/g, ' ').trim().slice(0, AGENT_LIMITS.MAX_INPUT_CHARS) : '';
  const f = p.focus;
  const focus = f === true || (typeof f === 'string' && ['1', 'true', 'yes'].includes(f.toLowerCase()));
  return { entry: parseEntry(p.entry), prompt: text.length > 0 ? text : null, focus };
}

/** What Today already knows, for Lumi's card. */
export type TodayContext = {
  /** Actions done and planned today. */
  done: number;
  total: number;
  /** Minutes in the short-video apps today, or null when there is no reading. */
  videoMinutes: number | null;
  /** Current streak in days. */
  streak: number;
  /** The streak is paused (waiting for a repair). */
  paused: boolean;
  /** Today's brainrot session or the daily video count is over its limit. */
  over: boolean;
  /** 20:00 or later. */
  late: boolean;
};

/** One short line of real numbers for Lumi's card on Today, or null when there are none. */
export function todayContextLine(c: TodayContext): string | null {
  const s = t.lumi.touch.context;
  const parts: string[] = [];
  if (c.total > 0) parts.push(c.done >= c.total ? s.allDone(c.total) : s.actionsLeft(c.total - c.done, c.total));
  if (c.videoMinutes != null && Number.isFinite(c.videoMinutes) && c.videoMinutes >= 0) parts.push(s.videoMinutes(Math.round(c.videoMinutes)));
  if (c.streak > 0 && !c.paused) parts.push(s.streak(c.streak));
  return parts.length ? `${parts.join('. ')}.` : null;
}

/** Two or three questions for the Today card, picked for this moment. The first is always "How am I doing today?". */
export function todaySuggestions(c: TodayContext): string[] {
  const p = t.lumi.touch.prompts;
  const out: string[] = [p.howToday];
  if (c.over) out.push(p.scrolling);
  if (c.paused) out.push(p.streakBack);
  else if (c.total > 0 && c.done < c.total) out.push(p.easier);
  else if (c.total > 0) out.push(p.keepGoing);
  if (out.length < 3) out.push(c.over ? p.breakNow : c.late ? p.breakNow : p.scrolling);
  return [...new Set(out)].slice(0, 3);
}

/**
 * The question under the week chart on Insights. When today is above the average of the other
 * days with a reading, ask about today; otherwise about the week.
 */
export function insightsPrompt(dailyMinutes: number[]): string {
  const p = t.lumi.touch.prompts;
  const vals = dailyMinutes.map((v) => (Number.isFinite(v) && v > 0 ? v : 0));
  const today = vals[vals.length - 1] ?? 0;
  const before = vals.slice(0, -1).filter((v) => v > 0);
  if (today > 0 && before.length > 0) {
    const avg = before.reduce((a, b) => a + b, 0) / before.length;
    if (today > avg) return p.todayHeavier;
  }
  return p.week;
}

/** The question under the limits on Feed. */
export function feedPrompt(overLimit: boolean): string {
  return overLimit ? t.lumi.touch.prompts.overLimit : t.lumi.touch.prompts.limit;
}
