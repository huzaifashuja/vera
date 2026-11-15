import { config } from '../config';
import { getActionsForDays, restoreActions } from '../db/actions';
import { savePlan, type Plan } from '../db/plans';
import { addDays, dayKey } from '../streak/dayKey';
import { withTimeout } from '../utils/devLog';
import { fromCloud, inList, toCloud } from './actionsMap';
import { ensureSession, getSupabase } from './client';

/**
 * The user's actions in their account (`user_actions`, owner-only), so a tick is never lost:
 * saved when it changes and in every sync cycle, read back after logging in. The phone stays the
 * place the app reads from; the account is its copy.
 */

/** How far back a log in restores actions and plans (the streak and plan history need them). */
export const RESTORE_DAYS = 90;
/** The days each sync cycle saves: earlier days can still be settled from the day's data. */
export const RECENT_DAYS = 4;

/** Days ending today, oldest first. */
export function recentDays(n: number, now = new Date()): string[] {
  const today = dayKey(now);
  return Array.from({ length: n }, (_, i) => addDays(today, -(n - 1 - i)));
}

/**
 * Saves these days' actions to the account, and removes rows the phone no longer has for those
 * days (an unfinished action replaced by a newer plan). Returns false when signed out, offline
 * or the save failed. Never throws.
 */
export async function pushActions(days: readonly string[]): Promise<boolean> {
  const supabase = getSupabase();
  const userId = await ensureSession();
  if (!supabase || !userId || days.length === 0) return false;
  try {
    const rows = await getActionsForDays(days);
    if (rows.length > 0) {
      const { error } = await withTimeout(
        supabase.from('user_actions').upsert(
          rows.map((a) => ({ user_id: userId, ...toCloud(a), updated_at: new Date().toISOString() })),
          { onConflict: 'user_id,id' },
        ),
        config.requestTimeoutMs,
      );
      if (error) {
        console.warn(`[actions] save failed: ${error.message}`);
        return false;
      }
    }
    for (const day of days) {
      const ids = rows.filter((r) => r.day === day).map((r) => r.id);
      let q = supabase.from('user_actions').delete().eq('user_id', userId).eq('day', day);
      if (ids.length > 0) q = q.not('id', 'in', inList(ids));
      const { error } = await withTimeout(q, config.requestTimeoutMs);
      if (error) console.warn(`[actions] cleanup failed for ${day}: ${error.message}`);
    }
    return true;
  } catch (e) {
    console.warn(`[actions] save failed: ${String(e)}`);
    return false;
  }
}

/** Saves the last few days. Used by the sync cycle and before logging out. */
export function pushRecentActions(now = new Date()): Promise<boolean> {
  return pushActions(recentDays(RECENT_DAYS, now));
}

/**
 * After logging in: brings back the account's actions (done or not) and plans for the last
 * RESTORE_DAYS days, so Today, the streak and the plan history are as they were. Returns how many
 * actions came back, or null when nothing could be read. Never throws.
 */
export async function pullActions(now = new Date()): Promise<number | null> {
  const supabase = getSupabase();
  const userId = await ensureSession();
  if (!supabase || !userId) return null;
  const since = addDays(dayKey(now), -RESTORE_DAYS);
  try {
    const { data, error } = await withTimeout(
      supabase.from('user_actions').select('*').eq('user_id', userId).gte('day', since).order('day'),
      config.requestTimeoutMs,
    );
    if (error) {
      console.warn(`[actions] restore failed: ${error.message}`);
      return null;
    }
    const rows = (data ?? []).map((r) => fromCloud(r as Record<string, unknown>)).filter((r) => r != null);
    await restoreActions(rows);

    // The plans too, so each day keeps its note and limits.
    const plans = await withTimeout(
      supabase.from('plans').select('day, plan, model').eq('user_id', userId).gte('day', since),
      config.requestTimeoutMs,
    );
    for (const p of plans.data ?? []) {
      const plan = p.plan as Plan | null;
      if (typeof p.day === 'string' && plan && Array.isArray(plan.actions)) await savePlan(p.day, plan, p.model ?? null);
    }
    return rows.length;
  } catch (e) {
    console.warn(`[actions] restore failed: ${String(e)}`);
    return null;
  }
}
