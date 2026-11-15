import { getDb, serialTransaction } from './index';

export type DailyHealth = {
  day: string;
  steps: number | null;
  sleep_start: number | null;
  sleep_end: number | null;
  sleep_min: number | null;
  active_min: number | null;
  resting_hr: number | null;
};

export async function upsertDailyHealth(rows: DailyHealth[]): Promise<void> {
  const db = await getDb();
  await serialTransaction(async (db) => {
    for (const r of rows) {
      await db.runAsync(
        'INSERT OR REPLACE INTO daily_health (day, steps, sleep_start, sleep_end, sleep_min, active_min, resting_hr) VALUES (?, ?, ?, ?, ?, ?, ?)',
        r.day,
        r.steps,
        r.sleep_start,
        r.sleep_end,
        r.sleep_min,
        r.active_min,
        r.resting_hr
      );
    }
  });
}

export async function getDailyHealth(fromDay: string, toDay: string): Promise<DailyHealth[]> {
  const db = await getDb();
  return db.getAllAsync<DailyHealth>(
    'SELECT * FROM daily_health WHERE day >= ? AND day <= ? ORDER BY day',
    fromDay,
    toDay
  );
}
