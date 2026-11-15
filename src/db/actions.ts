import type { AutoUpdate, MeasurableRow } from '../plan/autoDecision';
import type { Metric } from '../plan/targets';
import { dayKey } from '../streak/dayKey';
import { getDb, serialTransaction } from './index';
import type { Behavior } from './settings';

export type ActionRow = {
  id: string;
  day: string;
  title: string;
  behavior: Behavior | string;
  why: string;
  minutes: number;
  technique: string;
  source: string;
  done_at: number | null;
  /** A measurable target (src/plan/targets.ts), or null. */
  metric: Metric | null;
  target: number | null;
  /** The latest reading for the target. */
  measured: number | null;
  /** 1 when the app ticked it from the data, not the user. */
  auto_done: number;
  /** 1 once the day is over and the result is final. */
  settled: number;
  /** 1 when the user unticked it: the app does not tick it again. */
  user_set: number;
};

export type NewAction = Omit<ActionRow, 'done_at' | 'day' | 'source' | 'metric' | 'target' | 'measured' | 'auto_done' | 'settled' | 'user_set'> & {
  metric?: Metric | null;
  target?: number | null;
};

export async function getActionsForDay(day: string): Promise<ActionRow[]> {
  const db = await getDb();
  return db.getAllAsync<ActionRow>('SELECT * FROM actions WHERE day = ? ORDER BY rowid', day);
}

/**
 * Writes a day's plan. Rows already finished are kept untouched; unfinished rows from an
 * older plan for that day are replaced.
 */
export async function replaceDayActions(day: string, source: string, actions: NewAction[]): Promise<void> {
  const db = await getDb();
  await serialTransaction(async (db) => {
    await db.runAsync('DELETE FROM actions WHERE day = ? AND done_at IS NULL', day);
    for (const a of actions) {
      await db.runAsync(
        'INSERT OR IGNORE INTO actions (id, day, title, behavior, why, minutes, technique, source, metric, target) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        a.id,
        day,
        a.title,
        a.behavior,
        a.why,
        a.minutes,
        a.technique,
        source,
        a.metric ?? null,
        a.target ?? null
      );
    }
  });
}

/** Every action on the given days, for saving them to the account. */
export async function getActionsForDays(days: readonly string[]): Promise<ActionRow[]> {
  if (days.length === 0) return [];
  const db = await getDb();
  return db.getAllAsync<ActionRow>(
    `SELECT * FROM actions WHERE day IN (${days.map(() => '?').join(',')}) ORDER BY day, rowid`,
    ...days
  );
}

/** Writes actions read back from the account (after logging in), done state included. */
export async function restoreActions(rows: readonly ActionRow[]): Promise<void> {
  if (rows.length === 0) return;
  await serialTransaction(async (db) => {
    for (const a of rows) {
      await db.runAsync(
        `INSERT OR REPLACE INTO actions
          (id, day, title, behavior, why, minutes, technique, source, done_at, metric, target, measured, auto_done, settled, user_set)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        a.id,
        a.day,
        a.title,
        a.behavior,
        a.why,
        a.minutes,
        a.technique,
        a.source,
        a.done_at,
        a.metric,
        a.target,
        a.measured,
        a.auto_done,
        a.settled,
        a.user_set
      );
    }
  });
}

/** The user's own tick. Unticking also stops the app from ticking it again from the data. */
export async function setActionDone(id: string, done: boolean, nowMs = Date.now()): Promise<void> {
  const db = await getDb();
  if (done) {
    await db.runAsync('UPDATE actions SET done_at = ?, auto_done = 0 WHERE id = ?', nowMs, id);
  } else {
    await db.runAsync('UPDATE actions SET done_at = NULL, auto_done = 0, user_set = 1 WHERE id = ?', id);
  }
}

/** Actions with a target whose result is not final yet. */
export async function getMeasurableActions(): Promise<MeasurableRow[]> {
  const db = await getDb();
  return db.getAllAsync<MeasurableRow>(
    'SELECT id, day, metric, target, done_at, auto_done, user_set FROM actions WHERE metric IS NOT NULL AND settled = 0'
  );
}

export async function applyAutoUpdate(id: string, u: AutoUpdate): Promise<void> {
  const db = await getDb();
  if (u.doneAt != null) {
    await db.runAsync(
      'UPDATE actions SET measured = ?, settled = ?, done_at = ?, auto_done = 1 WHERE id = ? AND done_at IS NULL',
      u.measured,
      u.settled ? 1 : 0,
      u.doneAt,
      id
    );
  } else {
    await db.runAsync('UPDATE actions SET measured = ?, settled = ? WHERE id = ?', u.measured, u.settled ? 1 : 0, id);
  }
}

/** Earlier plan days, newest first: how many actions were planned and how many were done. */
export async function getPlanDays(beforeDay: string, limit = 7): Promise<{ day: string; planned: number; done: number }[]> {
  const db = await getDb();
  return db.getAllAsync<{ day: string; planned: number; done: number }>(
    'SELECT day, COUNT(*) AS planned, SUM(CASE WHEN done_at IS NOT NULL THEN 1 ELSE 0 END) AS done ' +
      'FROM actions WHERE day < ? GROUP BY day ORDER BY day DESC LIMIT ?',
    beforeDay,
    limit
  );
}

/** Local days that have at least one finished action. */
export async function getCompletedDays(): Promise<string[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ done_at: number }>('SELECT done_at FROM actions WHERE done_at IS NOT NULL');
  return Array.from(new Set(rows.map((r) => dayKey(r.done_at))));
}

/** Times of day (minutes after midnight) of the most recent finished actions. */
export async function getRecentDoneMinutes(limit = 7): Promise<number[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ done_at: number }>(
    'SELECT done_at FROM actions WHERE done_at IS NOT NULL ORDER BY done_at DESC LIMIT ?',
    limit
  );
  return rows.map((r) => {
    const d = new Date(r.done_at);
    return d.getHours() * 60 + d.getMinutes();
  });
}

export async function countDoneOnDay(day: string): Promise<number> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ n: number }>(
    'SELECT COUNT(*) AS n FROM actions WHERE day = ? AND done_at IS NOT NULL',
    day
  );
  return row?.n ?? 0;
}

/** Count of actions finished on a local day (by finish time, not plan day). */
export async function countDoneByFinishDay(day: string): Promise<number> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ done_at: number }>('SELECT done_at FROM actions WHERE done_at IS NOT NULL');
  return rows.filter((r) => dayKey(r.done_at) === day).length;
}
