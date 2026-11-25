import { getDb } from '../../db';
import { AGENT_LIMITS, type ConversationStore, type MemoryFact, type MemoryStore, type Turn } from '../types';

/**
 * Lumi's conversation and memory, on the phone only (SQLite tables lumi_turns and lumi_memory,
 * migration 4 in src/db/index.ts). Both are emptied by clearAllData on log out and delete account.
 */

/** Turns kept on the phone; older ones are dropped. */
const MAX_TURNS = 400;

export const conversationStore: ConversationStore = {
  async load() {
    const db = await getDb();
    const rows = await db.getAllAsync<{ json: string }>(
      'SELECT json FROM (SELECT json, ts, rowid AS r FROM lumi_turns ORDER BY ts DESC, r DESC LIMIT ?) ORDER BY ts ASC, r ASC',
      MAX_TURNS,
    );
    const out: Turn[] = [];
    for (const row of rows) {
      try {
        out.push(JSON.parse(row.json) as Turn);
      } catch {
        // A broken row is skipped.
      }
    }
    return out;
  },
  async append(turns) {
    if (turns.length === 0) return;
    const db = await getDb();
    for (const t of turns) {
      await db.runAsync('INSERT OR REPLACE INTO lumi_turns (id, json, ts) VALUES (?, ?, ?)', t.id, JSON.stringify(t), t.ts);
    }
    await db.runAsync(
      'DELETE FROM lumi_turns WHERE id NOT IN (SELECT id FROM lumi_turns ORDER BY ts DESC, rowid DESC LIMIT ?)',
      MAX_TURNS,
    );
  },
  async update(turn) {
    const db = await getDb();
    await db.runAsync('UPDATE lumi_turns SET json = ? WHERE id = ?', JSON.stringify(turn), turn.id);
  },
  async clear() {
    const db = await getDb();
    await db.runAsync('DELETE FROM lumi_turns');
  },
};

const memoryId = () => `m-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`;

export const memoryStore: MemoryStore = {
  async list() {
    const db = await getDb();
    const rows = await db.getAllAsync<{ id: string; text: string; created_at: number }>(
      'SELECT id, text, created_at FROM lumi_memory ORDER BY created_at ASC, rowid ASC',
    );
    return rows.map((r): MemoryFact => ({ id: r.id, text: r.text, createdAt: r.created_at }));
  },
  /** Keeps at most MAX_MEMORY facts: the oldest goes when a new one comes. Same text is not saved twice. */
  async add(text) {
    const clean = text.replace(/\s+/g, ' ').trim().slice(0, 200);
    if (!clean) throw new Error('empty fact');
    const db = await getDb();
    const same = await db.getFirstAsync<{ id: string; created_at: number }>('SELECT id, created_at FROM lumi_memory WHERE lower(text) = lower(?)', clean);
    if (same) return { id: same.id, text: clean, createdAt: same.created_at };
    const fact: MemoryFact = { id: memoryId(), text: clean, createdAt: Date.now() };
    await db.runAsync('INSERT INTO lumi_memory (id, text, created_at) VALUES (?, ?, ?)', fact.id, fact.text, fact.createdAt);
    await db.runAsync(
      'DELETE FROM lumi_memory WHERE id NOT IN (SELECT id FROM lumi_memory ORDER BY created_at DESC, rowid DESC LIMIT ?)',
      AGENT_LIMITS.MAX_MEMORY,
    );
    return fact;
  },
  async remove(id) {
    const db = await getDb();
    await db.runAsync('DELETE FROM lumi_memory WHERE id = ?', id);
  },
  async clear() {
    const db = await getDb();
    await db.runAsync('DELETE FROM lumi_memory');
  },
};

/** Removes Lumi's conversation and memory (also part of clearAllData in src/db/index.ts). */
export async function clearLumiData(): Promise<void> {
  await conversationStore.clear();
  await memoryStore.clear();
}
