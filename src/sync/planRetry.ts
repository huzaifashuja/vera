/**
 * When to ask for today's plan again after Gemini could not write one (the server returned its
 * fallback). Asking on every return to the app made each one wait about 25 s for Gemini while it
 * was overloaded, so after a fallback the app waits RETRY_MS before asking again. Pull to refresh
 * asks at once. Pure, unit tested (src/sync/__tests__/planRetry.test.ts).
 */

export const RETRY_MS = 30 * 60_000;

/** Saved in kv as JSON: the day it is for and the earliest time to ask again. */
export type PlanRetry = { day: string; after: number };

export function readRetry(json: string | null): PlanRetry | null {
  if (!json) return null;
  try {
    const r = JSON.parse(json) as Partial<PlanRetry>;
    return typeof r.day === 'string' && typeof r.after === 'number' && Number.isFinite(r.after) ? { day: r.day, after: r.after } : null;
  } catch {
    return null;
  }
}

/** Whether to ask now. A wait set for another day never blocks today's first plan. */
export function shouldAsk(retry: PlanRetry | null, day: string, nowMs: number, force = false): boolean {
  if (force || !retry || retry.day !== day) return true;
  return nowMs >= retry.after;
}

export function nextRetry(day: string, nowMs: number): PlanRetry {
  return { day, after: nowMs + RETRY_MS };
}
