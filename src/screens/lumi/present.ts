/**
 * Pure helpers for Lumi's chat (no React, unit tested in __tests__/present.test.ts): what the
 * tool-trace chips say, which privacy badge a reply gets, how bubbles group, where time headers go,
 * and how the usage chart scales.
 */
import type { Entry, ToolTrace, Turn } from '../../agent/types';
import { t } from '../../i18n';

const ENTRIES: Entry[] = ['chat', 'checkin_brainrot', 'checkin_lying', 'evening', 'today'];

/** A route or deep-link param as an Entry; anything unknown is a plain chat. */
export function parseEntry(raw: unknown): Entry {
  return typeof raw === 'string' && (ENTRIES as string[]).includes(raw) ? (raw as Entry) : 'chat';
}

/** The friendly line for one tool call, or null when it should not show (failed calls). */
export function traceLabel(trace: Pick<ToolTrace, 'tool' | 'args' | 'ok'>): string | null {
  if (!trace.ok) return null;
  const s = t.lumi.trace;
  switch (trace.tool) {
    case 'get_usage': {
      const range = String(trace.args?.range ?? '').toLowerCase().replace(/[\s-]+/g, '_');
      if (range === 'today') return s.usageToday;
      if (range === 'two_weeks' || range === '14d' || range === 'fortnight') return s.usageTwoWeeks;
      return s.usageWeek;
    }
    case 'get_today':
      return s.today;
    case 'get_streak':
      return s.streak;
    case 'suggest_break':
      return s.suggestBreak;
    case 'explain_vera':
      return s.explain;
    case 'get_research':
      return s.research;
    case 'get_memory':
      return s.memory;
    case 'swap_action':
      return s.swap;
    case 'mark_action_done':
      return s.markDone;
    case 'set_limit':
      return s.limit;
    case 'set_reminder':
      return s.reminder;
    case 'snooze_checkins':
      return s.snooze;
    case 'remember':
      return s.remember;
    case 'forget':
      return s.forget;
    case 'start_break':
      return s.startBreak;
    default:
      return s.other;
  }
}

/** Unique trace chip labels in call order. */
export function traceLabels(trace: ToolTrace[] | undefined): string[] {
  const out: string[] = [];
  for (const tr of trace ?? []) {
    const label = traceLabel(tr);
    if (label && !out.includes(label)) out.push(label);
  }
  return out;
}

/**
 * The trace labels as one quiet line: "Checked your week and today's plan". A label that starts
 * with the same verb as the first drops it; the others continue in lower case.
 */
export function traceSummary(labels: string[]): string | null {
  const list = labels.map((l) => l.trim()).filter(Boolean);
  if (!list.length) return null;
  const [first, ...rest] = list;
  const verb = first.split(' ')[0];
  const tail = rest.map((l) => (l.startsWith(`${verb} `) ? l.slice(verb.length + 1) : l.charAt(0).toLowerCase() + l.slice(1)));
  if (!tail.length) return first;
  const last = tail.pop()!;
  return [first, ...tail].join(', ') + ` and ${last}`;
}

export type ViaBadge = 'phone' | 'gemini' | null;

/**
 * Where a Lumi reply came from, for the small line under it. Nano is "On this phone", cloud is
 * "Gemini"; a written template says "On this phone" only where privacy is the point (crisis and
 * private replies), and nothing otherwise.
 */
export function viaBadge(turn: Pick<Turn, 'role' | 'via' | 'route'>): ViaBadge {
  if (turn.role !== 'lumi') return null;
  if (turn.via === 'nano') return 'phone';
  if (turn.via === 'cloud') return 'gemini';
  if (turn.via === 'rules' && (turn.route === 'crisis' || turn.route === 'private')) return 'phone';
  return null;
}

/** Messages closer than this stay in one group (one avatar, tight spacing). */
export const GROUP_GAP_MS = 5 * 60_000;
/** A time header appears when this much time passed since the message before. */
export const HEADER_GAP_MS = 30 * 60_000;

/** True when [cur] starts a new group of bubbles (the first message, a new speaker, or a pause). */
export function startsGroup(prev: Turn | undefined, cur: Turn): boolean {
  return !prev || prev.role !== cur.role || cur.ts - prev.ts > GROUP_GAP_MS;
}

/** True when [cur] needs a time header above it. */
export function needsTimeHeader(prev: Turn | undefined, cur: Turn): boolean {
  return !prev || cur.ts - prev.ts >= HEADER_GAP_MS;
}

export type ChartBar = { x: number; y: number; width: number; height: number; value: number };

/**
 * Bar geometry for the usage chart, in measured pixels (react-native-svg percentages render
 * wrong here). Bars share the width with a gap between them; the tallest fills [height]; a
 * zero day gets no bar (the chart draws a flat stub for it); any other value is at least [minBar].
 */
export function scaleBars(values: number[], width: number, height: number, gap = 6, minBar = 4): ChartBar[] {
  const n = values.length;
  if (n === 0 || width <= 0 || height <= 0) return [];
  const g = n > 1 ? Math.min(gap, width / (n * 2)) : 0;
  const barW = Math.max(1, (width - g * (n - 1)) / n);
  const max = Math.max(...values.map((v) => (Number.isFinite(v) && v > 0 ? v : 0)), 0);
  return values.map((raw, i) => {
    const v = Number.isFinite(raw) && raw > 0 ? raw : 0;
    const h = v <= 0 || max <= 0 ? 0 : Math.max(minBar, (v / max) * height);
    return { x: i * (barW + g), y: height - h, width: barW, height: h, value: v };
  });
}

/** A day key (YYYY-MM-DD) as a short weekday; any other label is shown as it is. */
export function dayLabel(day: string, style: 'narrow' | 'short' = 'narrow'): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!m) return day;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return d.toLocaleDateString(undefined, { weekday: style });
}

/** Minutes after midnight as a local time of day ("21:30" or "9:30 PM", by the phone's setting). */
export function timeOfDay(atMin: number): string {
  const m = Math.max(0, Math.min(24 * 60 - 1, Math.round(atMin)));
  const d = new Date(2000, 0, 1, Math.floor(m / 60), m % 60);
  return d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

/** The quick replies to show above the composer: starters before the first user message, else the latest Lumi offer. */
export function quickReplies(turns: Turn[], starters: readonly string[]): string[] {
  if (!turns.some((x) => x.role === 'user')) return [...starters].slice(0, 3);
  const last = turns[turns.length - 1];
  if (!last || last.role !== 'lumi') return [];
  return (last.suggestions ?? []).filter((s) => s.trim().length > 0).slice(0, 3);
}

/**
 * Merges what the engine returned into the shown turns. A returned turn that is already on screen
 * (an answered change, after a typed "yes") replaces it in place; the rest are appended. A new open
 * change closes older open ones, as the engine does in storage (one open change at a time).
 */
export function mergeTurns(prev: Turn[], added: Turn[]): Turn[] {
  const byId = new Map(added.map((x) => [x.id, x]));
  let out = prev.map((x) => byId.get(x.id) ?? x);
  const fresh = added.filter((x) => !prev.some((p) => p.id === x.id));
  if (fresh.some((x) => x.pending && !x.pending.state)) {
    out = out.map((x) => (x.pending && !x.pending.state ? { ...x, pending: { ...x.pending, state: 'declined' as const } } : x));
  }
  return [...out, ...fresh];
}
