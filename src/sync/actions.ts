import { doc, getDocs, orderBy, query, where, writeBatch } from '@react-native-firebase/firestore';

import { config } from '../config';
import { getActionsForDays, restoreActions } from '../db/actions';
import { savePlan, type Plan } from '../db/plans';
import { addDays, dayKey } from '../streak/dayKey';
import { withTimeout } from '../utils/devLog';
import { fromCloud, toCloud } from './actionsMap';
import { ensureSession, getDb, userCollection } from './client';

/**
 * The user's actions in their account (`users/{uid}/user_actions/{id}`, owner-only), so a tick is
 * never lost: saved when it changes and in every sync cycle, read back after logging in. The phone
 * stays the place the app reads from; the account is its copy.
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
  const db = getDb();
  const userId = await ensureSession();
  if (!db || !userId || days.length === 0) return false;
  try {
    const rows = await getActionsForDays(days);
    const col = userCollection(db, userId, 'user_actions');
    const keep = new Set(rows.map((r) => r.id));
    // Rows already in the account for these days that the phone no longer has.
    const stale: { ref: ReturnType<typeof doc> }[] = [];
    for (const day of days) {
      const snap = await withTimeout(getDocs(query(col, where('day', '==', day))), config.requestTimeoutMs);
      for (const d of snap.docs) if (!keep.has(d.id)) stale.push({ ref: d.ref });
    }
    // Firestore allows 500 writes per batch.
    const stamp = new Date().toISOString();
    const writes = [
      ...rows.map((a) => ({ ref: doc(col, a.id), data: { ...toCloud(a), updated_at: stamp } as Record<string, unknown> | null })),
      ...stale.map((s) => ({ ref: s.ref, data: null as Record<string, unknown> | null })),
    ];
    for (let i = 0; i < writes.length; i += 400) {
      const batch = writeBatch(db);
      for (const w of writes.slice(i, i + 400)) {
        if (w.data) batch.set(w.ref, w.data, { merge: true });
        else batch.delete(w.ref);
      }
      await withTimeout(batch.commit(), config.requestTimeoutMs);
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
  const db = getDb();
  const userId = await ensureSession();
  if (!db || !userId) return null;
  const since = addDays(dayKey(now), -RESTORE_DAYS);
  try {
    const snap = await withTimeout(
      getDocs(query(userCollection(db, userId, 'user_actions'), where('day', '>=', since), orderBy('day'))),
      config.requestTimeoutMs,
    );
    const rows = snap.docs.map((d) => fromCloud(d.data() as Record<string, unknown>)).filter((r) => r != null);
    await restoreActions(rows);

    // The plans too, so each day keeps its note and limits.
    const plans = await withTimeout(
      getDocs(query(userCollection(db, userId, 'plans'), where('day', '>=', since))),
      config.requestTimeoutMs,
    );
    for (const d of plans.docs) {
      const p = d.data() as { day?: unknown; plan?: Plan | null; model?: string | null };
      if (typeof p.day === 'string' && p.plan && Array.isArray(p.plan.actions)) await savePlan(p.day, p.plan, p.model ?? null);
    }
    return rows.length;
  } catch (e) {
    console.warn(`[actions] restore failed: ${String(e)}`);
    return null;
  }
}
