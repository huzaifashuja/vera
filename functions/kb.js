/**
 * Vera's knowledge base: pure helpers shared by the Cloud Functions (index.js) and the upload
 * script (scripts/kb/upload.mjs). No Firebase imports here, so it is unit tested in plain Node.
 *
 * A knowledge document ("doc") is one article Lumi may answer from:
 *   kind 'study'   a finding from a verified paper (doi.org link required, verified: true)
 *   kind 'app'     how Vera works (from the app's own code and settings)
 *   kind 'article' a longer text written or curated by the team (guides, explainers)
 *
 * Each doc is split into chunks; each chunk is embedded and stored in kb_chunks with the doc's
 * metadata, so a search hit carries everything Lumi needs to cite it.
 */

export const KINDS = ['study', 'app', 'article'];
export const EMBED_DIM = 768;
export const MAX_CHUNK_CHARS = 1200;
export const MAX_DOC_CHARS = 60000;
export const MAX_QUERY_CHARS = 300;
export const MAX_K = 8;

const ID = /^[a-z0-9][a-z0-9_-]{1,80}$/;
const DOI_URL = /^https:\/\/doi\.org\/10\.\d{4,9}\/\S+$/i;

/** Plain, short metadata only: strings, numbers, booleans and string lists. */
function cleanMeta(meta) {
  const out = {};
  if (!meta || typeof meta !== 'object') return out;
  for (const [k, v] of Object.entries(meta)) {
    if (!/^[a-z_]{1,40}$/.test(k)) continue;
    if (typeof v === 'string') out[k] = v.slice(0, 2000);
    else if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
    else if (typeof v === 'boolean') out[k] = v;
    else if (Array.isArray(v) && v.every((x) => typeof x === 'string')) out[k] = v.slice(0, 20).map((x) => x.slice(0, 300));
  }
  return out;
}

/**
 * Checks one incoming doc. Returns { ok: true, doc } or { ok: false, error }.
 * Studies must be verified and link to doi.org: Lumi never cites anything else.
 */
export function validateDoc(raw) {
  if (!raw || typeof raw !== 'object') return { ok: false, error: 'not an object' };
  const { id, kind, title, text } = raw;
  if (typeof id !== 'string' || !ID.test(id)) return { ok: false, error: `bad id: ${String(id)}` };
  if (!KINDS.includes(kind)) return { ok: false, error: `${id}: kind must be one of ${KINDS.join(', ')}` };
  if (typeof title !== 'string' || !title.trim()) return { ok: false, error: `${id}: title missing` };
  if (typeof text !== 'string' || !text.trim()) return { ok: false, error: `${id}: text missing` };
  if (text.length > MAX_DOC_CHARS) return { ok: false, error: `${id}: text longer than ${MAX_DOC_CHARS}` };
  const meta = cleanMeta(raw.meta);
  if (kind === 'study') {
    if (meta.verified !== true) return { ok: false, error: `${id}: a study must be verified (meta.verified true)` };
    if (typeof meta.url !== 'string' || !DOI_URL.test(meta.url)) return { ok: false, error: `${id}: a study needs a doi.org url` };
    if (typeof meta.citation !== 'string' || !meta.citation.trim()) return { ok: false, error: `${id}: a study needs a citation` };
  }
  if (meta.url && typeof meta.url === 'string' && !/^https:\/\//.test(meta.url)) return { ok: false, error: `${id}: url must be https` };
  const embedText = typeof raw.embedText === 'string' && raw.embedText.trim() ? raw.embedText.trim().slice(0, 4000) : undefined;
  return { ok: true, doc: { id, kind, title: title.trim().slice(0, 300), text: text.trim(), meta, ...(embedText ? { embedText } : {}) } };
}

/**
 * Splits text into chunks of at most [max] characters on paragraph, then sentence, boundaries.
 * Short docs (most studies and app topics) stay one chunk.
 */
export function chunkText(text, max = MAX_CHUNK_CHARS) {
  const paras = text
    .replace(/\r\n/g, '\n')
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  const pieces = [];
  for (const p of paras) {
    if (p.length <= max) {
      pieces.push(p);
      continue;
    }
    let cur = '';
    for (const s of p.split(/(?<=[.!?])\s+/)) {
      if (s.length > max) {
        if (cur) pieces.push(cur);
        for (let i = 0; i < s.length; i += max) pieces.push(s.slice(i, i + max));
        cur = '';
      } else if ((cur ? cur.length + 1 : 0) + s.length > max) {
        pieces.push(cur);
        cur = s;
      } else cur = cur ? `${cur} ${s}` : s;
    }
    if (cur) pieces.push(cur);
  }
  const chunks = [];
  let cur = '';
  for (const p of pieces) {
    if (!cur) cur = p;
    else if (cur.length + 2 + p.length <= max) cur = `${cur}\n\n${p}`;
    else {
      chunks.push(cur);
      cur = p;
    }
  }
  if (cur) chunks.push(cur);
  return chunks;
}

/** What gets embedded for one chunk: the title gives short chunks their context. */
export function embedInput(doc, chunk, chunkCount) {
  if (chunkCount === 1 && doc.embedText) return `${doc.title}\n${doc.embedText}\n${chunk}`;
  return `${doc.title}\n${chunk}`;
}

/** A stable content hash (FNV-1a, hex) so unchanged docs are not embedded again. */
export function hashDoc(doc) {
  const s = JSON.stringify([doc.kind, doc.title, doc.text, doc.embedText ?? '', doc.meta]);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

/** Checks a search request. Returns { ok: true, query, kinds, k } or { ok: false, error }. */
export function validateQuery(data) {
  const raw = data && typeof data.query === 'string' ? data.query : '';
  const query = raw.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, MAX_QUERY_CHARS);
  if (!query) return { ok: false, error: 'query missing' };
  const kinds = Array.isArray(data.kinds) ? data.kinds.filter((x) => KINDS.includes(x)) : KINDS;
  if (kinds.length === 0) return { ok: false, error: 'no valid kinds' };
  const kRaw = Number(data.k);
  const k = Number.isInteger(kRaw) && kRaw >= 1 ? Math.min(kRaw, MAX_K) : 4;
  return { ok: true, query, kinds, k };
}

/** Hits more than this much further than the best hit are dropped (weak tag-alongs). */
export const RELATIVE_MARGIN = 0.1;

/**
 * Turns nearest-neighbour rows into hits: drops rows past [maxDistance] or more than
 * RELATIVE_MARGIN behind the best, keeps the best chunk per doc, best first, at most [k].
 */
export function toHits(rows, k, maxDistance) {
  const best = new Map();
  for (const r of rows) {
    if (typeof r.distance !== 'number' || r.distance > maxDistance) continue;
    const prev = best.get(r.docId);
    if (!prev || r.distance < prev.distance) best.set(r.docId, r);
  }
  const sorted = [...best.values()].sort((a, b) => a.distance - b.distance);
  const cutoff = sorted.length ? sorted[0].distance + RELATIVE_MARGIN : 0;
  return sorted
    .filter((r) => r.distance <= cutoff)
    .slice(0, k)
    .map((r) => ({ docId: r.docId, kind: r.kind, title: r.title, text: r.text, meta: r.meta ?? {}, score: Math.round((1 - r.distance) * 1000) / 1000 }));
}
