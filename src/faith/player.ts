import { AYAH_AUDIO, BASMALA_AUDIO, type AyahAudio } from './recitations';
import { VERSES, type Verse } from './verses';

/**
 * The verse player's timeline, as pure functions (src/faith/__tests__/player.test.ts). A passage
 * plays as one track made of one file per ayah, with the basmala first when the passage shows it.
 * The screen keeps a playlist of those files; these functions turn "file and seconds into it"
 * into one position across the whole passage and back.
 */

/** How far the back and forward buttons move. */
export const SKIP_MS = 5000;

export type Segment = {
  /** "basmala", or the ayah's "surah:ayah". */
  id: string;
  /** The ayah's index in the passage (0 for its first ayah), or null for the basmala. */
  ayah: number | null;
  file: number;
  ms: number;
};

export type Track = {
  segments: Segment[];
  /** Where each segment starts, in ms from the start of the passage. */
  starts: number[];
  totalMs: number;
};

/** The track for a passage, or null when a recitation is missing (the screen then shows no player). */
export function trackFor(
  verse: Verse,
  audio: Readonly<Record<string, AyahAudio>> = AYAH_AUDIO,
  basmala: AyahAudio | null = BASMALA_AUDIO,
): Track | null {
  const segments: Segment[] = [];
  if (verse.basmala) {
    if (!basmala) return null;
    segments.push({ id: 'basmala', ayah: null, file: basmala.file, ms: basmala.ms });
  }
  for (let a = verse.from; a <= verse.to; a++) {
    const id = `${verse.surah}:${a}`;
    const clip = audio[id];
    if (!clip) return null;
    segments.push({ id, ayah: a - verse.from, file: clip.file, ms: clip.ms });
  }
  const starts: number[] = [];
  let total = 0;
  for (const s of segments) {
    starts.push(total);
    total += s.ms;
  }
  return { segments, starts, totalMs: total };
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Position in the passage for a segment and the time into it (clamped to that segment). */
export function positionOf(track: Track, index: number, offsetMs: number): number {
  const i = clamp(Math.round(index), 0, track.segments.length - 1);
  return track.starts[i] + clamp(offsetMs, 0, track.segments[i].ms);
}

/** The segment holding a position, and the time into it. The very end is the end of the last one. */
export function locate(track: Track, positionMs: number): { index: number; offsetMs: number } {
  const pos = clamp(positionMs, 0, track.totalMs);
  for (let i = track.segments.length - 1; i >= 0; i--) {
    if (pos >= track.starts[i] && (pos < track.starts[i] + track.segments[i].ms || i === track.segments.length - 1)) {
      return { index: i, offsetMs: pos - track.starts[i] };
    }
  }
  return { index: 0, offsetMs: 0 };
}

/** Back or forward by deltaMs, kept inside the passage. */
export function skip(track: Track, positionMs: number, deltaMs: number): number {
  return clamp(positionMs + deltaMs, 0, track.totalMs);
}

/** "0:07", "1:05". */
export function clock(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** A verse by its key ("7:170", "103:1-3"), or null. */
export function verseByKey(key: string, verses: readonly Verse[] = VERSES): Verse | null {
  return verses.find((v) => v.key === key) ?? null;
}

const MARK_ONLY = /^[ۖ-ۭ]+$/;
const AYAH_END = /^[۝٠-٩۰-۹0-9]+$/;

/**
 * An ayah's Uthmani text as words, matching the word positions of src/faith/wordTimings.ts (the
 * same split as scripts/make-word-timings.mjs). Split on spaces; a standalone Quranic mark
 * (U+06D6 to U+06ED: small high letters and pause marks) joins the word before it, or the word
 * after it when it leads the ayah (the rub el hizb); an ayah-end number glyph is left out.
 */
export function arabicWords(text: string): string[] {
  const out: string[] = [];
  let lead = '';
  for (const tok of text.split(/\s+/).filter(Boolean)) {
    if (AYAH_END.test(tok)) continue;
    if (MARK_ONLY.test(tok)) {
      if (out.length > 0) out[out.length - 1] += ` ${tok}`;
      else lead += `${tok} `;
    } else {
      out.push(lead + tok);
      lead = '';
    }
  }
  if (lead && out.length === 0) out.push(lead.trim());
  return out;
}

/**
 * The index of the word being recited at offsetMs into the ayah: the last word whose start is at
 * or before it, or -1 before the first word starts.
 */
export function wordAt(timings: readonly (readonly [number, number])[], offsetMs: number): number {
  let found = -1;
  for (let i = 0; i < timings.length; i++) {
    if (timings[i][0] <= offsetMs) found = i;
    else break;
  }
  return found;
}
