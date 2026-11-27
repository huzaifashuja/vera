import { REFERENCES, type ReferenceId } from '../../research/references';

/**
 * Checks every model reply before it is shown (docs/AGENT.md, Guardrails). Small fixes are made in
 * place (em dashes, emoji, markdown, length); anything that breaks a rule (medical claims, numbers
 * that are not the user's, links other than the cited studies) is rejected, and the agent shows a
 * safe template instead. Pure and unit tested.
 */

export type GuardResult = { ok: true; text: string } | { ok: false; reason: string };

/** Replies longer than this are cut to whole sentences within TRIM_WORDS. */
export const MAX_WORDS = 90;
export const TRIM_WORDS = 80;

/** Counts 0 to 5 are always fine ("one small step", "2 tasks"). */
const SMALL_MAX = 5;

/**
 * Numbers the product itself uses and Lumi may say: limit bounds, snooze lengths, a minute or ten.
 * They come from docs/AGENT.md and src/plan/limits.ts, not from studies.
 */
export const PRODUCT_NUMBERS = [5, 10, 15, 20, 30, 60, 90, 120, 300, 480, 12, 24, 7, 14];

const MEDICAL: { re: RegExp; why: string }[] = [
  {
    re: /\byou (have|might have|may have|probably have|likely have|could have|are suffering from|suffer from|seem to have|show signs of) (clinical |an? )?(depression|anxiety|adhd|ocd|insomnia|bipolar|ptsd|autism|eating disorder|disorder|addiction|condition)\b/i,
    why: 'diagnosis',
  },
  { re: /\byou(?:'re| are) (clinically )?(depressed|addicted|bipolar|anorexic|bulimic)\b/i, why: 'diagnosis' },
  { re: /diagnos/i, why: 'diagnosis' },
  { re: /prescri/i, why: 'prescription' },
  { re: /\b\d+(\.\d+)?\s?(mg|mcg|ml)\b|\bmg\b|\bmilligrams?\b/i, why: 'dose' },
  { re: /\bdosage\b|\bdose of\b|\bdoses\b/i, why: 'dose' },
  {
    re: /\b(melatonin|antidepressants?|ssris?|xanax|ambien|zolpidem|benzodiazepines?|sleeping pills?|medication|medicines?|pills?|ibuprofen|paracetamol|nicotine (gum|patch(es)?))\b/i,
    why: 'medication',
  },
  {
    re: /\b(i'?m|i am|as) (a |your |an )?(licensed |qualified )?(therapist|doctor|psychologist|psychiatrist|counsell?or|clinician|physician|nurse)\b/i,
    why: 'claims to be a clinician',
  },
  { re: /\bcure\b|\btreat(s|ment|ing)? (your|the) (depression|anxiety|insomnia|addiction|disorder)\b/i, why: 'treatment claim' },
  { re: /\bbrain training\b|\brewire your brain\b|\bboost(s)? your iq\b/i, why: 'brain training claim' },
];

const EMOJI =
  /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{2300}-\u{23FF}\u{FE0F}\u{200D}\u{20E3}\u{E0020}-\u{E007F}]/gu;

const URL = /\b(?:https?:\/\/|www\.)[^\s)]+/gi;

/** Every number in a value (deep), including digits inside strings such as action titles. */
export function collectNumbers(value: unknown, out: number[] = [], depth = 0): number[] {
  if (depth > 8 || value == null) return out;
  if (typeof value === 'number' && Number.isFinite(value)) {
    out.push(value);
  } else if (typeof value === 'string') {
    for (const n of numbersIn(value)) out.push(n);
  } else if (Array.isArray(value)) {
    const nums = value.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
    for (const v of value) collectNumbers(v, out, depth + 1);
    if (nums.length > 1) addDerived(nums, out);
    // Arrays of day rows: derive totals, averages and day-to-day differences per field.
    if (value.length > 1 && value.every((v) => v && typeof v === 'object' && !Array.isArray(v))) {
      const keys = new Set(value.flatMap((v) => Object.keys(v as object)));
      for (const k of keys) {
        const col = value.map((v) => (v as Record<string, unknown>)[k]).filter((x): x is number => typeof x === 'number' && Number.isFinite(x));
        if (col.length > 1) addDerived(col, out);
      }
    }
  } else if (typeof value === 'object') {
    for (const v of Object.values(value as object)) collectNumbers(v, out, depth + 1);
  }
  return out;
}

/** Sums, averages and differences the model may fairly state from a series of numbers. */
function addDerived(nums: number[], out: number[]): void {
  const sum = nums.reduce((a, b) => a + b, 0);
  out.push(sum, sum / nums.length);
  for (let i = 1; i < nums.length; i += 1) out.push(Math.abs(nums[i] - nums[i - 1]));
  const last = nums[nums.length - 1];
  out.push(Math.abs(last - sum / nums.length), Math.max(...nums), Math.min(...nums));
  // Changes in percent between the last two values.
  const prev = nums[nums.length - 2];
  if (prev) out.push(Math.abs(((last - prev) / prev) * 100));
}

/** Numbers in a reply, leaving out times of day ("21:40") and ordinals of list items. */
export function numbersIn(text: string): number[] {
  const noTimes = text.replace(/\b\d{1,2}:\d{2}\b/g, ' ').replace(/\b\d{1,2}(\.\d{2})?\s?(am|pm)\b/gi, ' ');
  // "98,299" is one number (a thousands separator), "3,5" a decimal comma.
  return [...noTimes.matchAll(/\d{1,3}(?:,\d{3})+(?![\d,])|\d+(?:[.,]\d+)?/g)].map((m) =>
    /^\d{1,3}(,\d{3})+$/.test(m[0]) ? Number(m[0].replace(/,/g, '')) : Number(m[0].replace(',', '.')),
  );
}

function allowedNumber(n: number, allowed: number[]): boolean {
  if (Number.isInteger(n) && n >= 0 && n <= SMALL_MAX) return true;
  return allowed.some((a) => Math.abs(a - n) < 0.01 || Math.round(a) === n || Math.round(a * 10) / 10 === n);
}

/** Cuts the reply to whole sentences within TRIM_WORDS; a single long sentence is cut at a word. */
export function trimWords(text: string, max = TRIM_WORDS): string {
  const sentences = text.match(/[^.!?]+[.!?]+["')\]]*\s*|[^.!?]+$/g) ?? [text];
  let out = '';
  let count = 0;
  for (const s of sentences) {
    const w = s.trim().split(/\s+/).filter(Boolean).length;
    if (count + w > max) break;
    out += s;
    count += w;
  }
  if (out.trim()) return out.trim();
  return `${text.trim().split(/\s+/).slice(0, max).join(' ').replace(/[,;:]$/, '')}.`;
}

export const wordCount = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;

/** Fixes what can be fixed in place: dashes, emoji, markdown, spacing. */
export function tidy(text: string): string {
  return text
    .replace(EMOJI, '')
    .replace(/\s*[—―]\s*/g, ', ')
    .replace(/\s+–\s+/g, ', ')
    .replace(/\s+--\s+/g, ', ')
    .replace(/\*\*|__|`/g, '')
    .replace(/^\s*#{1,6}\s+/gm, '')
    .replace(/^\s*[-*•]\s+/gm, '')
    .replace(/\[\[[A-Z_]+\]\]/g, '')
    .replace(/ +([,.!?])/g, '$1')
    .replace(/,\s*,/g, ',')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Checks one reply. [allowedNumbers] are the numbers in the snapshot, the tool results and the
 * user's own message (see collectNumbers); [allowedRefIds] are the studies the reply may link.
 */
export function checkReply(
  text: string,
  allowedNumbers: number[],
  allowedRefs: readonly (string | { url: string; year?: number })[] = [],
): GuardResult {
  // Ids name studies in the app's own lists; objects are studies the knowledge base returned
  // (verified, doi.org links only: functions/kb.js and knowledge/cloud.ts refuse anything else).
  const allowedRefIds = allowedRefs.filter((r): r is string => typeof r === 'string');
  const kbRefs = allowedRefs
    .filter((r): r is { url: string; year?: number } => typeof r !== 'string' && /^https:\/\/doi\.org\/10\./i.test(r.url))
    .map((r) => ({ doi: r.url.replace(/^https:\/\/doi\.org\//i, ''), year: r.year }));
  if (typeof text !== 'string' || text.trim().length === 0) return { ok: false, reason: 'empty' };
  let out = tidy(text);
  if (out.length === 0) return { ok: false, reason: 'empty' };

  for (const { re, why } of MEDICAL) if (re.test(out)) return { ok: false, reason: `medical: ${why}` };

  // Studies the tools returned: the app's references, or papers in Vera's research library
  // (knowledge/research.ts, loaded lazily so this module stays light for tests).
  let library: Record<string, { doi: string; year?: number }> = {};
  if (allowedRefIds.some((id) => !REFERENCES[id as ReferenceId])) {
    try {
      library = require('../knowledge/research').RESEARCH_SOURCES;
    } catch {
      library = {};
    }
  }
  const refs = allowedRefIds
    .map((id) => (REFERENCES[id as ReferenceId] as { doi: string; year?: number } | undefined) ?? library[id])
    .filter((r): r is { doi: string; year?: number } => !!r)
    .concat(kbRefs);
  for (const m of out.match(URL) ?? []) {
    const url = m.replace(/[.,;:!?]+$/, '').toLowerCase();
    const ok = refs.some((r) => url === `https://doi.org/${r.doi}`.toLowerCase() || url === `doi.org/${r.doi}`.toLowerCase());
    if (!ok) return { ok: false, reason: `link: ${m}` };
  }

  const allowed = [...allowedNumbers, ...PRODUCT_NUMBERS, ...refs.map((r) => r.year).filter((y): y is number => typeof y === 'number'), ...refs.flatMap((r) => collectNumbers(r.doi))];
  // DOIs inside allowed links are not numbers the user reads as facts.
  const withoutLinks = out.replace(URL, ' ');
  for (const n of numbersIn(withoutLinks)) {
    if (!allowedNumber(n, allowed)) return { ok: false, reason: `number: ${n}` };
  }

  if (wordCount(out) > MAX_WORDS) out = trimWords(out, TRIM_WORDS);
  return { ok: true, text: out };
}

// ---------- crisis and private replies ----------

/** Never in a crisis or private reply: breaks, games, streaks, plans, limits, tasks. */
const OFF_LIMITS_SENSITIVE =
  /\b(breaks?|game|games|play|playing|streaks?|plans?|planner|limits?|tasks?|oasis|moss blocks|find lumi|freezes?|check-?ins?)\b/i;

/** Also never in a crisis reply: activities. Lumi listens and points to people who can help. */
const OFF_LIMITS_CRISIS = /\b(stretch\w*|walk\w*|exercise\w*|workout|breathing (exercise|break)|breathe with|scroll\w*|videos?|reels?)\b/i;

/** Lumi never promises secrecy beyond "this stays on your phone". */
const CONFIDENTIALITY =
  /\bconfidential\w*|\b(won'?t|will not|never) (tell|share|report)\b|\bbetween (us|you and me)\b|\bno ?one (will|would|is going to) (ever )?know\b|\b(our|a|your) secret\b|\bkeep (it|this) (a )?secret\b/i;

/**
 * Extra checks for replies on the crisis and private routes (after checkReply). A reply that
 * mentions breaks, games, streaks or plans, offers an activity in a crisis, or promises secrecy is
 * rejected, and the agent uses a written reply instead.
 */
export function checkSensitive(text: string, route: 'crisis' | 'private'): GuardResult {
  if (typeof text !== 'string' || !text.trim()) return { ok: false, reason: 'empty' };
  const m = OFF_LIMITS_SENSITIVE.exec(text);
  if (m) return { ok: false, reason: `${route}: mentions ${m[0].toLowerCase()}` };
  if (route === 'crisis') {
    const a = OFF_LIMITS_CRISIS.exec(text);
    if (a) return { ok: false, reason: `crisis: activity ${a[0].toLowerCase()}` };
  }
  if (CONFIDENTIALITY.test(text)) return { ok: false, reason: `${route}: confidentiality promise` };
  return { ok: true, text };
}
