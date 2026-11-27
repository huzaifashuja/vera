/**
 * Keyword matching shared by Lumi's two knowledge bases (research.ts, app.ts). Deterministic and
 * small on purpose: the model picks the tool, this picks the entries, so what Lumi can say is
 * always one of the hand-written entries and never something the model made up.
 */

/** Lower case, curly quotes made straight, anything not a letter or digit turned into a space. */
export function normalize(text: string): string {
  return ` ${text
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/'/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()} `;
}

const cache = new Map<string, RegExp>();

/**
 * Whether a keyword occurs in normalized text. Keywords of four letters or more also match longer
 * words that start with them ("habit" matches "habits", "scroll" matches "scrolling"); shorter ones
 * ("ai", "bed", "nap") must be whole words. A keyword ending in "$" is always a whole word.
 */
export function hasKeyword(normalized: string, keyword: string): boolean {
  let re = cache.get(keyword);
  if (!re) {
    const whole = keyword.endsWith('$');
    const kw = normalize(whole ? keyword.slice(0, -1) : keyword).trim();
    const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    re = whole || kw.length <= 3 ? new RegExp(` ${escaped} `) : new RegExp(` ${escaped}`);
    cache.set(keyword, re);
  }
  return re.test(normalized);
}

export type Matchable<T extends string> = {
  id: string;
  topics: readonly T[];
  /** Words that point to this entry (weight 1 each). */
  keywords: readonly string[];
  /** Distinctive phrases that point to it strongly (weight 3 each). */
  phrases: readonly string[];
};

/** Points for the topic the model asked for. */
export const TOPIC_POINTS = 4;
/** Below this, a question does not match an entry at all. */
export const MIN_POINTS = 2;

export function scoreEntry<T extends string>(entry: Matchable<T>, normalized: string | null, topic: T | null): number {
  let score = 0;
  if (normalized) {
    for (const k of entry.keywords) if (hasKeyword(normalized, k)) score += 1;
    for (const p of entry.phrases) if (hasKeyword(normalized, p)) score += 3;
  }
  if (topic && entry.topics.includes(topic)) score += TOPIC_POINTS;
  return score;
}

/**
 * The best entries for a question and/or topic: at least MIN_POINTS, at least half the best
 * score, at most [max], best first (ties keep the list order, which puts the main entry first).
 */
export function rank<T extends string, E extends Matchable<T>>(
  entries: readonly E[],
  question: string | null,
  topic: T | null,
  max: number,
): E[] {
  const normalized = question ? normalize(question) : null;
  const scored = entries
    .map((entry, i) => ({ entry, i, score: scoreEntry(entry, normalized, topic) }))
    .filter((s) => s.score >= MIN_POINTS);
  if (scored.length === 0) return [];
  const best = Math.max(...scored.map((s) => s.score));
  return scored
    .filter((s) => s.score * 2 >= best)
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .slice(0, max)
    .map((s) => s.entry);
}

/** An optional short text argument from the model (a question), cleaned and capped. */
export function questionArg(args: Record<string, unknown>, name = 'question'): string | null {
  const raw = args[name];
  if (typeof raw !== 'string') return null;
  const q = raw.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 300);
  return q.length > 0 ? q : null;
}
