import { config } from '../config';
import { breaksSince, restoreBreaks } from '../db/breaks';
import { withTimeout } from '../utils/devLog';
import { breakFromCloud, breakToCloud } from './breaksMap';
import { ensureSession, getSupabase } from './client';

/**
 * The user's breaks in their account (`break_sessions`, owner-only), so the adaptive levels and
 * "Your recent breaks" survive logging out and a new phone. Saved after each break and in every
 * sync cycle; read back after logging in.
 */

const DAY_MS = 86_400_000;
/** The days each save covers (a break saved offline goes up with a later one). */
export const RECENT_BREAK_DAYS = 7;
/** How far back a log in restores breaks (the levels use each game's last 20 rounds). */
export const RESTORE_BREAK_DAYS = 180;

/** Saves the breaks of the last few days. False when signed out, offline or it failed. Never throws. */
export async function pushRecentBreaks(now = Date.now()): Promise<boolean> {
  const supabase = getSupabase();
  const userId = await ensureSession();
  if (!supabase || !userId) return false;
  try {
    const rows = await breaksSince(now - RECENT_BREAK_DAYS * DAY_MS);
    if (rows.length === 0) return true;
    const { error } = await withTimeout(
      supabase
        .from('break_sessions')
        .upsert(rows.map((b) => ({ user_id: userId, ...breakToCloud(b) })), { onConflict: 'user_id,started_at,game' }),
      config.requestTimeoutMs,
    );
    if (error) console.warn(`[breaks] save failed: ${error.message}`);
    return !error;
  } catch (e) {
    console.warn(`[breaks] save failed: ${String(e)}`);
    return false;
  }
}

/** After logging in: brings back the account's breaks. Returns how many, or null. Never throws. */
export async function pullBreaks(now = Date.now()): Promise<number | null> {
  const supabase = getSupabase();
  const userId = await ensureSession();
  if (!supabase || !userId) return null;
  try {
    const { data, error } = await withTimeout(
      supabase
        .from('break_sessions')
        .select('started_at, game, duration_s, completed, level, score, trigger')
        .eq('user_id', userId)
        .gte('started_at', now - RESTORE_BREAK_DAYS * DAY_MS)
        .order('started_at'),
      config.requestTimeoutMs,
    );
    if (error) {
      console.warn(`[breaks] restore failed: ${error.message}`);
      return null;
    }
    const rows = (data ?? []).map((r) => breakFromCloud(r as Record<string, unknown>)).filter((r) => r != null);
    await restoreBreaks(rows);
    return rows.length;
  } catch (e) {
    console.warn(`[breaks] restore failed: ${String(e)}`);
    return null;
  }
}
