import { kvGet, kvSet } from '../db/settings';
import { pickVerse, recordPick, type PickInput, type VerseHistoryEntry } from './pick';
import type { Verse } from './verses';

/** kv key for the verses already shown (phone only, like the other kv settings; never synced). */
const HISTORY_KEY = 'faith_verse_history';

export async function loadVerseHistory(): Promise<VerseHistoryEntry[]> {
  try {
    const raw = await kvGet(HISTORY_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (h): h is VerseHistoryEntry => !!h && typeof h.day === 'string' && typeof h.key === 'string',
    );
  } catch {
    return [];
  }
}

/** Today's verse from the user's own data. The first pick of the day is stored, so it stays all day. */
export async function todayVerse(input: Omit<PickInput, 'history'>): Promise<Verse> {
  const history = await loadVerseHistory();
  const verse = pickVerse({ ...input, history });
  if (!history.some((h) => h.day === input.day && h.key === verse.key)) {
    try {
      await kvSet(HISTORY_KEY, JSON.stringify(recordPick(history, input.day, verse.key)));
    } catch {
      // Not saved: the same day still gives the same verse from the seed, unless the data changed.
    }
  }
  return verse;
}

/** Called when the user turns the verse off, so nothing about it stays on the phone. */
export async function clearVerseHistory(): Promise<void> {
  try {
    await kvSet(HISTORY_KEY, '[]');
  } catch {
    // Nothing to clear.
  }
}
