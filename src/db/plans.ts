import type { ActionTarget } from '../plan/targets';
import { getDb } from './index';

export type PlanAction = {
  id: string;
  title: string;
  behavior: string;
  why: string;
  minutes: number;
  technique: string;
  /** A measurable target the app can check from the day's data. */
  target?: ActionTarget | null;
};

export type Plan = {
  actions: PlanAction[];
  note: string;
  /** Minutes of brainrot in one session before the brainrot box opens, set by the plan agent. */
  brainrotLimitMin?: number;
  /** Every check-in limit for the day (src/plan/limits.ts). */
  limits?: Record<string, number>;
};

export type CachedPlan = { day: string; plan: Plan; model: string | null; fetchedAt: number };

export async function savePlan(day: string, plan: Plan, model: string | null): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    'INSERT OR REPLACE INTO plans (day, plan_json, model, fetched_at) VALUES (?, ?, ?, ?)',
    day,
    JSON.stringify(plan),
    model,
    Date.now()
  );
}

/** The most recent cached plan (any day), or null. */
export async function getLatestPlan(): Promise<CachedPlan | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ day: string; plan_json: string; model: string | null; fetched_at: number }>(
    'SELECT * FROM plans ORDER BY day DESC LIMIT 1'
  );
  if (!row) return null;
  try {
    return { day: row.day, plan: JSON.parse(row.plan_json) as Plan, model: row.model, fetchedAt: row.fetched_at };
  } catch {
    return null;
  }
}

export async function getPlanForDay(day: string): Promise<CachedPlan | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ day: string; plan_json: string; model: string | null; fetched_at: number }>(
    'SELECT * FROM plans WHERE day = ?',
    day
  );
  if (!row) return null;
  try {
    return { day: row.day, plan: JSON.parse(row.plan_json) as Plan, model: row.model, fetchedAt: row.fetched_at };
  } catch {
    return null;
  }
}
