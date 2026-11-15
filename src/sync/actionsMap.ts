import type { ActionRow } from '../db/actions';
import { isMetric } from '../plan/targets';

/**
 * How a local action maps to its `user_actions` row in Supabase and back. Pure, unit tested
 * (src/sync/__tests__/actionsMap.test.ts). The phone keeps flags as 0/1; the server as booleans.
 */

export type ActionCloudRow = {
  id: string;
  day: string;
  title: string;
  behavior: string;
  why: string;
  minutes: number;
  technique: string;
  source: string;
  metric: string | null;
  target: number | null;
  measured: number | null;
  done_at: number | null;
  auto_done: boolean;
  settled: boolean;
  user_set: boolean;
};

export function toCloud(a: ActionRow): ActionCloudRow {
  return {
    id: a.id,
    day: a.day,
    title: a.title,
    behavior: String(a.behavior),
    why: a.why ?? '',
    minutes: a.minutes,
    technique: a.technique ?? '',
    source: a.source,
    metric: a.metric ?? null,
    target: a.target ?? null,
    measured: a.measured ?? null,
    done_at: a.done_at ?? null,
    auto_done: a.auto_done === 1,
    settled: a.settled === 1,
    user_set: a.user_set === 1,
  };
}

const num = (v: unknown): number | null => {
  const n = typeof v === 'string' ? Number(v) : v;
  return typeof n === 'number' && Number.isFinite(n) ? n : null;
};

/** A row read back from Supabase, checked field by field; null when it cannot be an action. */
export function fromCloud(r: Record<string, unknown>): ActionRow | null {
  if (typeof r.id !== 'string' || typeof r.day !== 'string' || typeof r.title !== 'string') return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(r.day)) return null;
  const metric = isMetric(r.metric) ? r.metric : null;
  return {
    id: r.id,
    day: r.day,
    title: r.title,
    behavior: typeof r.behavior === 'string' ? r.behavior : 'movement',
    why: typeof r.why === 'string' ? r.why : '',
    minutes: Math.max(1, Math.round(num(r.minutes) ?? 5)),
    technique: typeof r.technique === 'string' ? r.technique : '',
    source: typeof r.source === 'string' ? r.source : 'plan',
    done_at: num(r.done_at),
    metric,
    target: metric ? num(r.target) : null,
    measured: metric ? num(r.measured) : null,
    auto_done: r.auto_done === true ? 1 : 0,
    settled: r.settled === true ? 1 : 0,
    user_set: r.user_set === true ? 1 : 0,
  };
}

/** A PostgREST "in" list of ids, each quoted, for deleting a day's rows the phone no longer has. */
export function inList(ids: readonly string[]): string {
  return `(${ids.map((id) => `"${id.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`).join(',')})`;
}
