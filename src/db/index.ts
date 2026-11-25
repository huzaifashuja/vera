import * as SQLite from 'expo-sqlite';

/**
 * Local database (separate from the native capture store in filesDir/sukoon.db).
 * Everything the app layer knows lives here: actions, streak, health summaries and settings.
 */

const DB_NAME = 'sukoon-app.db';

const SCHEMA = `
PRAGMA journal_mode = WAL;
CREATE TABLE IF NOT EXISTS actions (
  id TEXT PRIMARY KEY NOT NULL,
  day TEXT NOT NULL,
  title TEXT NOT NULL,
  behavior TEXT NOT NULL,
  why TEXT NOT NULL DEFAULT '',
  minutes INTEGER NOT NULL DEFAULT 5,
  technique TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT 'starter',
  done_at INTEGER
);
CREATE INDEX IF NOT EXISTS actions_day ON actions(day);
CREATE TABLE IF NOT EXISTS streak_state (
  id INTEGER PRIMARY KEY NOT NULL CHECK (id = 1),
  current INTEGER NOT NULL DEFAULT 0,
  longest INTEGER NOT NULL DEFAULT 0,
  total_active INTEGER NOT NULL DEFAULT 0,
  freezes INTEGER NOT NULL DEFAULT 0,
  run INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'idle',
  paused_streak INTEGER NOT NULL DEFAULT 0,
  paused_day TEXT,
  repair_until TEXT,
  last_completed_day TEXT,
  updated_at INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS outcome_log (
  day TEXT PRIMARY KEY NOT NULL,
  completed INTEGER NOT NULL DEFAULT 0,
  used_freeze INTEGER NOT NULL DEFAULT 0,
  repaired INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS daily_health (
  day TEXT PRIMARY KEY NOT NULL,
  steps INTEGER,
  sleep_start INTEGER,
  sleep_end INTEGER,
  sleep_min INTEGER,
  active_min INTEGER,
  resting_hr INTEGER
);
CREATE TABLE IF NOT EXISTS kv (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS plans (
  day TEXT PRIMARY KEY NOT NULL,
  plan_json TEXT NOT NULL,
  model TEXT,
  fetched_at INTEGER NOT NULL
);
`;

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

/**
 * Schema changes after the first release, applied once each in order. The database's
 * user_version records how many have run. Never edit an entry; add a new one.
 */
const MIGRATIONS = [
  // 1: measurable tasks (a target per action, what was measured, and how it was ticked).
  `ALTER TABLE actions ADD COLUMN metric TEXT;
   ALTER TABLE actions ADD COLUMN target REAL;
   ALTER TABLE actions ADD COLUMN measured REAL;
   ALTER TABLE actions ADD COLUMN auto_done INTEGER NOT NULL DEFAULT 0;
   ALTER TABLE actions ADD COLUMN settled INTEGER NOT NULL DEFAULT 0;
   ALTER TABLE actions ADD COLUMN user_set INTEGER NOT NULL DEFAULT 0;`,
  // 2: breaks (mini-games) played, for the recommender and adaptive levels (src/breaks).
  `CREATE TABLE IF NOT EXISTS break_sessions (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     game TEXT NOT NULL,
     started_at INTEGER NOT NULL,
     duration_s INTEGER NOT NULL,
     completed INTEGER NOT NULL,
     level INTEGER NOT NULL,
     score REAL,
     trigger TEXT
   );
   CREATE INDEX IF NOT EXISTS break_sessions_started ON break_sessions (started_at);`,
  // 3: settings that belong to this phone, remembered per account through a log out
  // (src/auth/phoneMemory.ts). Not cleared by clearAllData; deleting the account removes it.
  `CREATE TABLE IF NOT EXISTS phone_memory (
     user_id TEXT PRIMARY KEY NOT NULL,
     json TEXT NOT NULL,
     saved_at INTEGER NOT NULL
   );`,
  // 4: Lumi's conversation and the facts the user asked it to remember (src/agent/engine/store.ts).
  // Phone only; cleared with everything else on log out and delete account.
  `CREATE TABLE IF NOT EXISTS lumi_turns (
     id TEXT PRIMARY KEY NOT NULL,
     json TEXT NOT NULL,
     ts INTEGER NOT NULL
   );
   CREATE INDEX IF NOT EXISTS lumi_turns_ts ON lumi_turns (ts);
   CREATE TABLE IF NOT EXISTS lumi_memory (
     id TEXT PRIMARY KEY NOT NULL,
     text TEXT NOT NULL,
     created_at INTEGER NOT NULL
   );`,
];

async function migrate(db: SQLite.SQLiteDatabase): Promise<void> {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const from = row?.user_version ?? 0;
  for (let i = from; i < MIGRATIONS.length; i += 1) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(MIGRATIONS[i]);
    });
    await db.execAsync(`PRAGMA user_version = ${i + 1}`);
  }
}

/**
 * One transaction at a time on the shared connection. Two screens (or the sync cycle and Today)
 * writing at once used to fail with "cannot start a transaction within a transaction"; each
 * transaction now waits for the one before it. A failed transaction does not block the next.
 */
let txQueue: Promise<unknown> = Promise.resolve();
export function serialTransaction(work: (db: SQLite.SQLiteDatabase) => Promise<void>): Promise<void> {
  const run = txQueue.then(async () => {
    const db = await getDb();
    await db.withTransactionAsync(() => work(db));
  });
  txQueue = run.catch(() => {});
  return run;
}

export function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync(DB_NAME);
      await db.execAsync(SCHEMA);
      await migrate(db);
      return db;
    })();
  }
  return dbPromise;
}

/** Opens the database and creates tables. Call once at start. */
export async function initDb(): Promise<void> {
  await getDb();
}

/**
 * Removes every row from every personal table (log out and delete account). The per-account
 * phone memory stays; delete account removes it separately (forgetPhoneSettings).
 */
export async function clearAllData(): Promise<void> {
  const db = await getDb();
  await db.execAsync(`
    DELETE FROM actions;
    DELETE FROM streak_state;
    DELETE FROM outcome_log;
    DELETE FROM daily_health;
    DELETE FROM kv;
    DELETE FROM plans;
    DELETE FROM break_sessions;
    DELETE FROM lumi_turns;
    DELETE FROM lumi_memory;
  `);
}
