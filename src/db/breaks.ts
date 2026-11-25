import type { BreakId } from '../breaks/catalog';
import type { BreakRecord } from '../breaks/engine';
import { getDb, serialTransaction } from './index';

/** What opened the break: the brainrot box, a Lumi notification, or the user from Today. */
/** Where a break was started from; 'lumi' is a break card in Lumi's chat. */
export type BreakTrigger = 'box' | 'notification' | 'today' | 'tab' | 'lumi';

/** Stores one break, finished or not. Saved to the account by src/sync/breaks.ts. */
export async function recordBreak(r: BreakRecord & { trigger?: BreakTrigger }): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    'INSERT INTO break_sessions (game, started_at, duration_s, completed, level, score, trigger) VALUES (?, ?, ?, ?, ?, ?, ?)',
    r.game,
    r.startedAt,
    Math.round(r.durationS),
    r.completed ? 1 : 0,
    r.level,
    r.score,
    r.trigger ?? null,
  );
}

/** Recent breaks, newest first (the engine's history). */
export async function recentBreaks(limit = 60): Promise<BreakRecord[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{
    game: string;
    started_at: number;
    duration_s: number;
    completed: number;
    level: number;
    score: number | null;
  }>('SELECT game, started_at, duration_s, completed, level, score FROM break_sessions ORDER BY started_at DESC LIMIT ?', limit);
  return rows.map((r) => ({
    game: r.game as BreakId,
    startedAt: r.started_at,
    durationS: r.duration_s,
    completed: r.completed === 1,
    level: r.level,
    score: r.score,
  }));
}

/** Finished breaks on one local day (for Today and the streak). */
export async function breaksDoneOn(dayStartMs: number, dayEndMs: number): Promise<number> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ n: number }>(
    'SELECT COUNT(*) AS n FROM break_sessions WHERE completed = 1 AND started_at >= ? AND started_at < ?',
    dayStartMs,
    dayEndMs,
  );
  return row?.n ?? 0;
}

/** A stored break with its trigger, as saved to the account. */
export type StoredBreak = BreakRecord & { trigger: BreakTrigger | null };

/** Breaks that started at or after [sinceMs], oldest first (for saving to the account). */
export async function breaksSince(sinceMs: number): Promise<StoredBreak[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{
    game: string;
    started_at: number;
    duration_s: number;
    completed: number;
    level: number;
    score: number | null;
    trigger: string | null;
  }>('SELECT game, started_at, duration_s, completed, level, score, trigger FROM break_sessions WHERE started_at >= ? ORDER BY started_at', sinceMs);
  return rows.map((r) => ({
    game: r.game as BreakId,
    startedAt: r.started_at,
    durationS: r.duration_s,
    completed: r.completed === 1,
    level: r.level,
    score: r.score,
    trigger: (r.trigger as BreakTrigger | null) ?? null,
  }));
}

/** Writes breaks read back from the account (after logging in), skipping any already here. */
export async function restoreBreaks(rows: readonly StoredBreak[]): Promise<void> {
  if (rows.length === 0) return;
  await serialTransaction(async (db) => {
    for (const r of rows) {
      await db.runAsync(
        `INSERT INTO break_sessions (game, started_at, duration_s, completed, level, score, trigger)
          SELECT ?, ?, ?, ?, ?, ?, ?
          WHERE NOT EXISTS (SELECT 1 FROM break_sessions WHERE game = ? AND started_at = ?)`,
        r.game,
        r.startedAt,
        Math.round(r.durationS),
        r.completed ? 1 : 0,
        r.level,
        r.score,
        r.trigger,
        r.game,
        r.startedAt,
      );
    }
  });
}
