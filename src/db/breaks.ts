import type { BreakId } from '../breaks/catalog';
import type { BreakRecord } from '../breaks/engine';
import { getDb } from './index';

/** What opened the break: the brainrot box, a Suki notification, or the user from Today. */
export type BreakTrigger = 'box' | 'notification' | 'today' | 'tab';

/** Stores one break, finished or not. Stays on the phone. */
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
