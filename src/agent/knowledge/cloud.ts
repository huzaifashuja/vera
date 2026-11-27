/**
 * Lumi's knowledge base on Firebase (docs/KNOWLEDGE.md): Firestore vector search behind the
 * kbSearch Cloud Function. The tools (get_research, explain_vera) ask it first and fall back to the
 * on-phone library (research.ts, app.ts) when it is off, offline, slow or finds nothing.
 *
 * Only the question the model passes to a tool is sent, never the user's numbers. The private and
 * crisis routes never call tools, so feelings never reach it.
 *
 * The searcher is installed by the app (src/agent/index.ts, getLumiAgent); tests leave it unset or
 * install a fake, so nothing here touches the network in tests.
 */

export type KbKind = 'study' | 'app' | 'article';

export type KbHit = {
  docId: string;
  kind: KbKind;
  title: string;
  /** The matching passage. */
  text: string;
  /** What the document carries for citing it (strings, numbers, booleans, string lists). */
  meta: Record<string, string | number | boolean | string[]>;
  /** 0 to 1, higher is closer. */
  score: number;
};

export type KbSearch = (query: string, kinds: readonly KbKind[], k: number) => Promise<KbHit[] | null>;

let searcher: KbSearch | null = null;

export function setKbSearch(fn: KbSearch | null): void {
  searcher = fn;
}

/** Hits for a question, or null when the cloud search is not available (never throws). */
export async function searchKnowledge(query: string, kinds: readonly KbKind[], k: number): Promise<KbHit[] | null> {
  if (!searcher) return null;
  try {
    return await searcher(query, kinds, k);
  } catch {
    return null;
  }
}

const KINDS: readonly string[] = ['study', 'app', 'article'];

function cleanMeta(raw: unknown): KbHit['meta'] {
  const out: KbHit['meta'] = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof v === 'string') out[k] = v.slice(0, 2000);
    else if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
    else if (typeof v === 'boolean') out[k] = v;
    else if (Array.isArray(v) && v.every((x) => typeof x === 'string')) out[k] = v.slice(0, 20) as string[];
  }
  return out;
}

/** Checks the function's reply; anything malformed is dropped. Studies must be verified with a doi.org link. */
export function parseHits(raw: unknown): KbHit[] | null {
  if (!Array.isArray(raw)) return null;
  const hits: KbHit[] = [];
  for (const h of raw.slice(0, 8)) {
    if (!h || typeof h !== 'object') continue;
    const r = h as Record<string, unknown>;
    if (typeof r.docId !== 'string' || typeof r.kind !== 'string' || !KINDS.includes(r.kind)) continue;
    if (typeof r.title !== 'string' || typeof r.text !== 'string' || !r.text.trim()) continue;
    const meta = cleanMeta(r.meta);
    if (r.kind === 'study' && (meta.verified !== true || typeof meta.url !== 'string' || !/^https:\/\/doi\.org\/10\./i.test(meta.url))) continue;
    hits.push({
      docId: r.docId,
      kind: r.kind as KbKind,
      title: r.title.slice(0, 300),
      text: r.text.slice(0, 1500),
      meta,
      score: typeof r.score === 'number' ? r.score : 0,
    });
  }
  return hits;
}

/** A meta value as a string, or undefined. */
export const metaStr = (h: KbHit, key: string): string | undefined => (typeof h.meta[key] === 'string' ? (h.meta[key] as string) : undefined);
export const metaNum = (h: KbHit, key: string): number | undefined => (typeof h.meta[key] === 'number' ? (h.meta[key] as number) : undefined);
