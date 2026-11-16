import { arabicWords, clock, locate, positionOf, skip, SKIP_MS, trackFor, verseByKey, wordAt } from '../player';
import { AYAH_AUDIO, BASMALA_AUDIO } from '../recitations';
import { VERSES, type Verse } from '../verses';
import { WORD_TIMINGS } from '../wordTimings';

const verse = (over: Partial<Verse>): Verse => ({
  key: '2:153',
  surah: 2,
  from: 153,
  to: 153,
  surahName: 'Al-Baqara',
  theme: 'patience',
  arabic: ['x'],
  english: ['y'],
  ...over,
});
const audio = { '2:153': { file: 1, ms: 8000 }, '94:5': { file: 2, ms: 3000 }, '94:6': { file: 3, ms: 4000 }, '103:1': { file: 4, ms: 2000 } };
const basmala = { file: 9, ms: 6000 };

describe('every verse has its recitation', () => {
  test('all ayat and the basmala are bundled', () => {
    for (const v of VERSES) {
      const track = trackFor(v);
      expect(track).not.toBeNull();
      expect(track!.segments.filter((s) => s.ayah != null)).toHaveLength(v.to - v.from + 1);
      expect(track!.totalMs).toBeGreaterThan(0);
    }
    expect(BASMALA_AUDIO).not.toBeNull();
    expect(Object.keys(AYAH_AUDIO).length).toBe(VERSES.reduce((n, v) => n + v.to - v.from + 1, 0));
  });
});

describe('trackFor', () => {
  test('one segment per ayah, in order, with start times', () => {
    const t = trackFor(verse({ key: '94:5-6', surah: 94, from: 5, to: 6 }), audio, basmala)!;
    expect(t.segments.map((s) => [s.id, s.ayah])).toEqual([
      ['94:5', 0],
      ['94:6', 1],
    ]);
    expect(t.starts).toEqual([0, 3000]);
    expect(t.totalMs).toBe(7000);
  });

  test('the basmala comes first when the passage shows it', () => {
    const t = trackFor(verse({ key: '103:1', surah: 103, from: 1, to: 1, basmala: 'b' }), audio, basmala)!;
    expect(t.segments.map((s) => [s.id, s.ayah])).toEqual([
      ['basmala', null],
      ['103:1', 0],
    ]);
    expect(t.totalMs).toBe(8000);
  });

  test('a missing recitation gives no track', () => {
    expect(trackFor(verse({ key: '2:154', from: 154, to: 154 }), audio, basmala)).toBeNull();
    expect(trackFor(verse({ key: '103:1', surah: 103, from: 1, to: 1, basmala: 'b' }), audio, null)).toBeNull();
  });
});

describe('positions across files', () => {
  const t = trackFor(verse({ key: '94:5-6', surah: 94, from: 5, to: 6 }), audio, basmala)!;

  test('locate and positionOf are inverses', () => {
    expect(locate(t, 0)).toEqual({ index: 0, offsetMs: 0 });
    expect(locate(t, 2999)).toEqual({ index: 0, offsetMs: 2999 });
    expect(locate(t, 3000)).toEqual({ index: 1, offsetMs: 0 });
    expect(locate(t, 7000)).toEqual({ index: 1, offsetMs: 4000 });
    expect(positionOf(t, 1, 1500)).toBe(4500);
    expect(positionOf(t, 1, 99999)).toBe(7000);
  });

  test('skipping 5 seconds stays inside the passage and crosses files', () => {
    expect(SKIP_MS).toBe(5000);
    expect(skip(t, 1000, SKIP_MS)).toBe(6000);
    expect(locate(t, skip(t, 1000, SKIP_MS))).toEqual({ index: 1, offsetMs: 3000 });
    expect(skip(t, 6000, SKIP_MS)).toBe(7000);
    expect(skip(t, 2000, -SKIP_MS)).toBe(0);
  });
});

test('clock and verseByKey', () => {
  expect(clock(0)).toBe('0:00');
  expect(clock(7400)).toBe('0:07');
  expect(clock(65000)).toBe('1:05');
  expect(verseByKey('103:1-3')?.surahName).toBeTruthy();
  expect(verseByKey('1:1')).toBeNull();
});

describe('word by word', () => {
  const timings = [
    [200, 900],
    [900, 1500],
    [1500, 2400],
  ] as const;

  test('wordAt picks the last word started, or -1 before the first', () => {
    expect(wordAt(timings, 0)).toBe(-1);
    expect(wordAt(timings, 199)).toBe(-1);
    expect(wordAt(timings, 200)).toBe(0);
    expect(wordAt(timings, 899)).toBe(0);
    expect(wordAt(timings, 900)).toBe(1);
    expect(wordAt(timings, 2000)).toBe(2);
    expect(wordAt(timings, 99999)).toBe(2);
    expect(wordAt([], 500)).toBe(-1);
  });

  test('arabicWords joins standalone marks and drops the ayah-end number', () => {
    expect(arabicWords('أ ب ۚ ج')).toEqual(['أ', 'ب ۚ', 'ج']);
    expect(arabicWords('۞ قُلْ يَـٰعِبَادِىَ')).toEqual(['۞ قُلْ', 'يَـٰعِبَادِىَ']);
    expect(arabicWords('أ  ب ۝١٢')).toEqual(['أ', 'ب']);
    expect(arabicWords('')).toEqual([]);
  });

  test('every timed ayah has one timing per word of its text, in order', () => {
    const texts = new Map<string, string>();
    for (const v of VERSES) v.arabic.forEach((a, i) => texts.set(`${v.surah}:${v.from + i}`, a));
    expect(Object.keys(WORD_TIMINGS).length).toBeGreaterThan(0);
    for (const [ref, pairs] of Object.entries(WORD_TIMINGS)) {
      const text = texts.get(ref);
      expect(text).toBeDefined();
      expect(pairs).toHaveLength(arabicWords(text!).length);
      for (let i = 1; i < pairs.length; i++) expect(pairs[i][0]).toBeGreaterThanOrEqual(pairs[i - 1][0]);
      expect(pairs[pairs.length - 1][1]).toBeLessThanOrEqual(AYAH_AUDIO[ref].ms + 60);
    }
  });

  test('words joined back with spaces are the verbatim text', () => {
    for (const v of VERSES) for (const a of v.arabic) expect(arabicWords(a).join(' ')).toBe(a.trim().replace(/\s+/g, ' '));
  });
});
