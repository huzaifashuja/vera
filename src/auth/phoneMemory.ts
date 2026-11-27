import { getDb } from '../db';
import { hasSetting, kvGet, kvSet, loadSettings, saveSetting, type DataSources, type HealthOptIn } from '../db/settings';
import { SOS_ANSWERED_KEY, SOS_CONTACT_KEY } from '../support/contact';
import { readContact, type SosContact } from '../support/rules';

/**
 * Settings that belong to this phone, not the account: the data sources, the Health Connect
 * types, Wi-Fi only downloads, the verses already shown (no-repeat history) and the optional
 * "someone you trust" contact (src/support). They never leave
 * the phone. The verse preference itself is also in the account (src/sync/profileMap.ts); it is
 * kept here too for accounts whose profile does not have it yet. Logging out clears the phone, so
 * these are kept per account in `phone_memory` first and brought back when the same account logs
 * in again on this phone. Deleting the account removes them.
 */

export type PhoneMemory = {
  sources?: DataSources;
  health?: HealthOptIn;
  modelWifiOnly?: boolean;
  /** Only present when the user answered the verse question. */
  faithVerse?: boolean;
  faithHistory?: string;
  /** The optional "someone you trust" contact (src/support): phone only, never synced. */
  sosContact?: SosContact;
  /** The setup step for it was answered (saved or "Not now"). */
  sosAnswered?: boolean;
};

const FAITH_HISTORY_KEY = 'faith_verse_history';

const isBool = (v: unknown): v is boolean => typeof v === 'boolean';
const boolRecord = <K extends string>(v: unknown, keys: readonly K[]): Record<K, boolean> | undefined =>
  !!v && typeof v === 'object' && keys.every((k) => isBool((v as Record<string, unknown>)[k]))
    ? (Object.fromEntries(keys.map((k) => [k, (v as Record<string, boolean>)[k]])) as Record<K, boolean>)
    : undefined;

/** Reads a saved memory, keeping only well-formed values. Pure, unit tested. */
export function readMemory(json: string | null): PhoneMemory | null {
  if (!json) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return null;
  }
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const out: PhoneMemory = {};
  const sources = boolRecord(r.sources, ['capture', 'usage', 'health'] as const);
  if (sources) out.sources = sources;
  const health = boolRecord(r.health, ['steps', 'sleep', 'exercise', 'restingHr'] as const);
  if (health) out.health = health;
  if (isBool(r.modelWifiOnly)) out.modelWifiOnly = r.modelWifiOnly;
  if (isBool(r.faithVerse)) out.faithVerse = r.faithVerse;
  if (typeof r.faithHistory === 'string') out.faithHistory = r.faithHistory;
  const sos = readContact(r.sosContact);
  if (sos) out.sosContact = sos;
  if (isBool(r.sosAnswered)) out.sosAnswered = r.sosAnswered;
  return out;
}

/** Saves this phone's settings for the account that is logging out. Never throws. */
export async function rememberPhoneSettings(userId: string): Promise<void> {
  try {
    const s = await loadSettings();
    const memory: PhoneMemory = { sources: s.sources, health: s.health, modelWifiOnly: s.modelWifiOnly };
    if (await hasSetting('faithVerse')) {
      memory.faithVerse = s.faithVerse;
      const history = await kvGet(FAITH_HISTORY_KEY);
      if (history) memory.faithHistory = history;
    }
    const sos = readContact(await kvGet(SOS_CONTACT_KEY));
    if (sos) memory.sosContact = sos;
    if ((await kvGet(SOS_ANSWERED_KEY)) === '1') memory.sosAnswered = true;
    const db = await getDb();
    await db.runAsync(
      'INSERT OR REPLACE INTO phone_memory (user_id, json, saved_at) VALUES (?, ?, ?)',
      userId,
      JSON.stringify(memory),
      Date.now(),
    );
  } catch (e) {
    console.warn(`[phone memory] not saved: ${String(e)}`);
  }
}

/**
 * Brings back this account's phone settings, if it logged out on this phone before. With
 * [keepFaith] the verse preference already came from the account, which is newer than this
 * phone's memory of it, so only the verse history is restored.
 */
export async function restorePhoneSettings(userId: string, { keepFaith = false }: { keepFaith?: boolean } = {}): Promise<PhoneMemory | null> {
  try {
    const db = await getDb();
    const row = await db.getFirstAsync<{ json: string }>('SELECT json FROM phone_memory WHERE user_id = ?', userId);
    const memory = readMemory(row?.json ?? null);
    if (!memory) return null;
    if (memory.sources) await saveSetting('sources', memory.sources);
    if (memory.health) await saveSetting('health', memory.health);
    if (memory.modelWifiOnly != null) await saveSetting('modelWifiOnly', memory.modelWifiOnly);
    if (memory.faithVerse != null && !keepFaith) await saveSetting('faithVerse', memory.faithVerse);
    if (memory.faithHistory) await kvSet(FAITH_HISTORY_KEY, memory.faithHistory);
    if (memory.sosContact) await kvSet(SOS_CONTACT_KEY, JSON.stringify(memory.sosContact));
    if (memory.sosAnswered) await kvSet(SOS_ANSWERED_KEY, '1');
    return memory;
  } catch (e) {
    console.warn(`[phone memory] not restored: ${String(e)}`);
    return null;
  }
}

/** Deleting the account: nothing of it stays on this phone. */
export async function forgetPhoneSettings(userId: string | null): Promise<void> {
  try {
    const db = await getDb();
    if (userId) await db.runAsync('DELETE FROM phone_memory WHERE user_id = ?', userId);
    else await db.runAsync('DELETE FROM phone_memory');
  } catch {
    // Nothing to forget.
  }
}
