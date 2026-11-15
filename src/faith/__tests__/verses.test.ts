import { AYAH_COUNTS, BOX_VERSE_KEY, VERSES, type VerseTheme } from '../verses';

/**
 * The curated list is generated from the Tanzil and Pickthall files (scripts/make-verses.mjs, which
 * also checks every ayah byte for byte against them with --check). These tests guard the shape.
 */
const THEMES: VerseTheme[] = ['time', 'speech', 'rest', 'patience', 'hope', 'gratitude', 'moderation', 'calm'];

describe('curated verses', () => {
  it('has between 25 and 35 entries with unique keys', () => {
    expect(VERSES.length).toBeGreaterThanOrEqual(25);
    expect(VERSES.length).toBeLessThanOrEqual(35);
    expect(new Set(VERSES.map((v) => v.key)).size).toBe(VERSES.length);
  });

  it('every key exists in the Quran', () => {
    expect(AYAH_COUNTS).toHaveLength(114);
    for (const v of VERSES) {
      const m = /^(\d+):(\d+)(?:-(\d+))?$/.exec(v.key);
      expect(m).not.toBeNull();
      const surah = Number(m![1]);
      const from = Number(m![2]);
      const to = m![3] ? Number(m![3]) : from;
      expect([v.surah, v.from, v.to]).toEqual([surah, from, to]);
      expect(surah).toBeGreaterThanOrEqual(1);
      expect(surah).toBeLessThanOrEqual(114);
      expect(from).toBeGreaterThanOrEqual(1);
      expect(to).toBeGreaterThanOrEqual(from);
      expect(to).toBeLessThanOrEqual(AYAH_COUNTS[surah - 1]);
    }
  });

  it('has one Arabic and one English string per ayah, none empty', () => {
    for (const v of VERSES) {
      const n = v.to - v.from + 1;
      expect(v.arabic).toHaveLength(n);
      expect(v.english).toHaveLength(n);
      for (const s of [...v.arabic, ...v.english]) expect(s.trim().length).toBeGreaterThan(0);
      // Arabic letters in the Arabic, none in the English.
      for (const a of v.arabic) expect(a).toMatch(/[؀-ۿ]/);
      for (const e of v.english) expect(e).not.toMatch(/[؀-ۿ]/);
      expect(v.surahName.length).toBeGreaterThan(0);
    }
  });

  it('splits the basmala only from a surah first ayah', () => {
    for (const v of VERSES) {
      if (v.basmala) expect(v.from).toBe(1);
      else if (v.from === 1) expect([1, 9]).toContain(v.surah);
    }
  });

  it('covers every theme and includes the box verse as time and attention', () => {
    for (const th of THEMES) expect(VERSES.some((v) => v.theme === th)).toBe(true);
    const box = VERSES.find((v) => v.key === BOX_VERSE_KEY);
    expect(box?.theme).toBe('time');
  });

  it('includes the verses named in the brief, with their themes', () => {
    const theme = (k: string) => VERSES.find((v) => v.key === k)?.theme;
    expect(theme('103:1-3')).toBe('time');
    expect(theme('78:9-11')).toBe('rest');
    expect(theme('30:23')).toBe('rest');
    expect(theme('2:153')).toBe('patience');
    expect(theme('14:7')).toBe('gratitude');
    expect(theme('7:31')).toBe('moderation');
    expect(theme('13:28')).toBe('calm');
    expect(theme('94:5-6')).toBe('hope');
  });
});
