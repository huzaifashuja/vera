/**
 * Argument checks shared by Lumi's tools. The model's arguments are never trusted: every tool
 * reads them through these helpers, and write tools run the same checks again in run().
 */

export type Checked<T> = { ok: true; value: T } | { ok: false; error: string };

export const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });

/** A whole number (Gemini sends integers as JSON numbers; "5" strings are accepted too). */
export function intArg(args: Record<string, unknown>, name: string, min: number, max: number): Checked<number> {
  const raw = args[name];
  const n = typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : raw;
  if (typeof n !== 'number' || !Number.isFinite(n) || !Number.isInteger(n)) {
    return fail(`${name} must be a whole number from ${min} to ${max}.`);
  }
  if (n < min || n > max) return fail(`${name} must be from ${min} to ${max}, got ${n}.`);
  return { ok: true, value: n };
}

export function enumArg<T extends string>(args: Record<string, unknown>, name: string, allowed: readonly T[]): Checked<T> {
  const raw = args[name];
  if (typeof raw === 'string' && (allowed as readonly string[]).includes(raw)) return { ok: true, value: raw as T };
  return fail(`${name} must be one of: ${allowed.join(', ')}.`);
}

/** Like enumArg for numbers (30, 60 or 120). */
export function numEnumArg<T extends number>(args: Record<string, unknown>, name: string, allowed: readonly T[]): Checked<T> {
  const raw = args[name];
  const n = typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : raw;
  if (typeof n === 'number' && (allowed as readonly number[]).includes(n)) return { ok: true, value: n as T };
  return fail(`${name} must be one of: ${allowed.join(', ')}.`);
}

export function idArg(args: Record<string, unknown>, name: string): Checked<string> {
  const raw = args[name];
  if (typeof raw !== 'string' || raw.trim() === '' || raw.length > 128) return fail(`${name} must be an id string.`);
  return { ok: true, value: raw.trim() };
}

const CONTROL = /[\u0000-\u001f\u007f]/g;
const EMOJI = /\p{Extended_Pictographic}|️/gu;

/**
 * Text the user will see (an action title, a remembered fact): one line, no control characters,
 * no emoji, and long dashes turned into plain hyphens (the app's text rules).
 */
export function cleanText(raw: string): string {
  return raw
    .replace(CONTROL, ' ')
    .replace(EMOJI, '')
    .replace(/\s*[—–]\s*/g, ' - ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function textArg(args: Record<string, unknown>, name: string, minLen: number, maxLen: number): Checked<string> {
  const raw = args[name];
  if (typeof raw !== 'string') return fail(`${name} must be text.`);
  const value = cleanText(raw);
  if (value.length < minLen) return fail(`${name} is too short (at least ${minLen} characters).`);
  if (value.length > maxLen) return fail(`${name} is too long (at most ${maxLen} characters).`);
  return { ok: true, value };
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Minutes after midnight as "HH:MM". */
export const hhmm = (min: number) => `${pad(Math.floor(min / 60) % 24)}:${pad(min % 60)}`;

/** "HH:MM" (24 hour, "7:30" allowed) to minutes after midnight. */
export function timeArg(args: Record<string, unknown>, name: string): Checked<number> {
  const raw = args[name];
  const m = typeof raw === 'string' ? /^\s*([01]?\d|2[0-3]):([0-5]\d)\s*$/.exec(raw) : null;
  if (!m) return fail(`${name} must be a 24-hour time like "07:30" or "21:00".`);
  return { ok: true, value: Number(m[1]) * 60 + Number(m[2]) };
}

/** "1 hour", "2 hours", "30 minutes". */
export function durationText(min: number): string {
  if (min % 60 === 0) return `${min / 60} ${min === 60 ? 'hour' : 'hours'}`;
  return `${min} minutes`;
}
