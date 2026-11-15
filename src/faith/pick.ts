import { BOX_VERSE_KEY, VERSES, type Verse, type VerseTheme } from './verses';

/**
 * Which verse to show. Pure and unit tested (src/faith/__tests__/pick.test.ts).
 * The verse is chosen on the phone from the curated list in verses.ts; nothing here writes,
 * changes or interprets verse text, it only picks one and joins its ayat for display.
 */

/** One shown verse: the day key (YYYY-MM-DD) and the verse key. */
export type VerseHistoryEntry = { day: string; key: string };

/** A verse shown on one day is not shown again for this many days. */
export const NO_REPEAT_DAYS = 14;
/** History kept, in days (enough for the no-repeat window). */
export const HISTORY_DAYS = 30;

export type PickInput = {
  /** Today's day key, YYYY-MM-DD. */
  day: string;
  hour: number;
  /** Brainrot minutes today reached the user's per-session limit. */
  brainrotHigh: boolean;
  /** The user has the sleep goal. */
  sleepGoal: boolean;
  /** The streak is paused (a missed day waiting for repair). */
  streakBroken: boolean;
  /** Every action today is done. */
  dayComplete: boolean;
  history: readonly VerseHistoryEntry[];
};

/** Otherwise the theme rotates by day through these. */
export const ROTATION: readonly VerseTheme[] = ['calm', 'moderation', 'speech', 'gratitude', 'hope', 'patience', 'time', 'rest'];

/** Whole days since 1970-01-01 for a YYYY-MM-DD key (calendar days, no time zone drift). */
export function dayNumber(day: string): number {
  const [y, m, d] = day.split('-').map(Number);
  return Math.floor(Date.UTC(y, (m ?? 1) - 1, d ?? 1) / 86_400_000);
}

/** A stable seed from the day key (FNV-1a), so the pick stays the same all day. */
export function daySeed(day: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < day.length; i++) {
    h ^= day.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** The themes the user's own data points to, most fitting first. The rotation follows as a fallback. */
export function themesFor(input: Omit<PickInput, 'history'>): VerseTheme[] {
  const rotate = ROTATION.map((_, i) => ROTATION[(dayNumber(input.day) + i) % ROTATION.length]);
  let first: VerseTheme[] = [];
  if (input.brainrotHigh) first = ['time'];
  else if (input.hour >= 21) first = ['rest'];
  else if (input.streakBroken) first = ['patience', 'hope'];
  else if (input.dayComplete) first = ['gratitude'];
  else if (input.sleepGoal) first = ['rest'];
  return [...first, ...rotate.filter((th) => !first.includes(th))];
}

/** Verse keys shown in the no-repeat window before [day] (today itself excluded). */
export function recentKeys(history: readonly VerseHistoryEntry[], day: string): Set<string> {
  const today = dayNumber(day);
  const out = new Set<string>();
  for (const h of history) {
    const ago = today - dayNumber(h.day);
    if (ago > 0 && ago < NO_REPEAT_DAYS) out.add(h.key);
  }
  return out;
}

/**
 * Today's verse. If one was already picked today it is kept, so it stays fixed all day.
 * Otherwise: the first theme (in themesFor order) that still has a verse not shown in the last
 * 14 days, and within it a verse chosen by the day's seed. With more verses than days in the
 * window, a fresh verse always exists; if not, the least recently shown one is used.
 */
export function pickVerse(input: PickInput, verses: readonly Verse[] = VERSES): Verse {
  const byKey = new Map(verses.map((v) => [v.key, v]));
  const kept = input.history.find((h) => h.day === input.day);
  if (kept && byKey.has(kept.key)) return byKey.get(kept.key)!;

  const recent = recentKeys(input.history, input.day);
  const seed = daySeed(input.day);
  for (const theme of themesFor(input)) {
    const fresh = verses.filter((v) => v.theme === theme && !recent.has(v.key));
    if (fresh.length > 0) return fresh[seed % fresh.length];
  }
  const fresh = verses.filter((v) => !recent.has(v.key));
  if (fresh.length > 0) return fresh[seed % fresh.length];
  // Every verse was shown recently: the one shown longest ago.
  const last = new Map<string, number>();
  for (const h of input.history) last.set(h.key, Math.max(last.get(h.key) ?? -Infinity, dayNumber(h.day)));
  return [...verses].sort((a, b) => (last.get(a.key) ?? -Infinity) - (last.get(b.key) ?? -Infinity))[0];
}

/** History with today's pick recorded (one entry per day), trimmed to HISTORY_DAYS. */
export function recordPick(history: readonly VerseHistoryEntry[], day: string, key: string): VerseHistoryEntry[] {
  const today = dayNumber(day);
  return [...history.filter((h) => h.day !== day && today - dayNumber(h.day) < HISTORY_DAYS), { day, key }].sort((a, b) =>
    a.day < b.day ? -1 : a.day > b.day ? 1 : 0,
  );
}

/** Themes for the small verse after Breathe or Stretch. */
const BREAK_THEMES: readonly VerseTheme[] = ['calm', 'rest', 'hope', 'patience'];
/** Short enough to sit under a break result. */
const BREAK_MAX_CHARS = 140;

/** The calm verse shown after a breathing or stretch break: short, fixed for the day. */
export function breakVerse(day: string, verses: readonly Verse[] = VERSES): Verse {
  const short = verses.filter((v) => BREAK_THEMES.includes(v.theme) && englishText(v).length <= BREAK_MAX_CHARS);
  const pool = short.length > 0 ? short : verses;
  return pool[daySeed(`break:${day}`) % pool.length];
}

/** The time-and-attention verse in the brainrot box. */
export function boxVerse(verses: readonly Verse[] = VERSES): Verse {
  return verses.find((v) => v.key === BOX_VERSE_KEY) ?? verses[0];
}

/** Reference line, e.g. "Al-Asr 103:1-3". */
export function reference(v: Verse): string {
  return `${v.surahName} ${v.key}`;
}

/** The English ayat joined with spaces, each one unchanged. */
export function englishText(v: Verse): string {
  return v.english.join(' ');
}

const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const arabicNumber = (n: number) => String(n).replace(/\d/g, (d) => ARABIC_DIGITS[Number(d)]);

/**
 * The Arabic ayat joined for display, each unchanged and followed by the end-of-ayah sign (U+06DD)
 * with its number, which Amiri draws as the ornate ayah marker.
 */
export function arabicText(v: Verse): string {
  return v.arabic.map((a, i) => `${a} ۝${arabicNumber(v.from + i)}`).join(' ');
}

/** The one line the brainrot box shows: the English, then the reference. */
export function boxLine(verses: readonly Verse[] = VERSES): string {
  const v = boxVerse(verses);
  return `${englishText(v)}\n${reference(v)}`;
}
