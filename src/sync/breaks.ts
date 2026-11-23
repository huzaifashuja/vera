import { doc, getDocs, orderBy, query, where, writeBatch } from '@react-native-firebase/firestore';

import { config } from '../config';
import { breaksSince, restoreBreaks } from '../db/breaks';
import { withTimeout } from '../utils/devLog';
import { breakFromCloud, breakToCloud } from './breaksMap';
import { ensureSession, getDb, userCollection } from './client';

/**
 * The user's breaks in their account (`users/{uid}/break_sessions/{startedAt}_{game}`, owner-only),
 * so the adaptive levels and "Your recent breaks" survive logging out and a new phone. Saved after
 * each break and in every sync cycle; read back after logging in.
 */

const DAY_MS = 86_400_000;
/** The days each save covers (a break saved offline goes up with a later one). */
export const RECENT_BREAK_DAYS = 7;
/** How far back a log in restores breaks (the levels use each game's last 20 rounds). */
export const RESTORE_BREAK_DAYS = 180;

/** Saves the breaks of the last few days. False when signed out, offline or it failed. Never throws. */
export async function pushRecentBreaks(now = Date.now()): Promise<boolean> {
  const db = getDb();
  const userId = await ensureSession();
  if (!db || !userId) return false;
  try {
    const rows = await breaksSince(now - RECENT_BREAK_DAYS * DAY_MS);
    if (rows.length === 0) return true;
    const col = userCollection(db, userId, 'break_sessions');
    for (let i = 0; i < rows.length; i += 400) {
      const batch = writeBatch(db);
      for (const b of rows.slice(i, i + 400)) batch.set(doc(col, `${b.startedAt}_${b.game}`), breakToCloud(b), { merge: true });
      await withTimeout(batch.commit(), config.requestTimeoutMs);
    }
    return true;
  } catch (e) {
    console.warn(`[breaks] save failed: ${String(e)}`);
    return false;
  }
}

/** After logging in: brings back the account's breaks. Returns how many, or null. Never throws. */
export async function pullBreaks(now = Date.now()): Promise<number | null> {
  const db = getDb();
  const userId = await ensureSession();
  if (!db || !userId) return null;
  try {
    const snap = await withTimeout(
      getDocs(
        query(
          userCollection(db, userId, 'break_sessions'),
          where('started_at', '>=', now - RESTORE_BREAK_DAYS * DAY_MS),
          orderBy('started_at'),
        ),
      ),
      config.requestTimeoutMs,
    );
    const rows = snap.docs.map((d) => breakFromCloud(d.data() as Record<string, unknown>)).filter((r) => r != null);
    await restoreBreaks(rows);
    return rows.length;
  } catch (e) {
    console.warn(`[breaks] restore failed: ${String(e)}`);
    return null;
  }
}
