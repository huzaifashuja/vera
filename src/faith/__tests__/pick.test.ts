import {
  NO_REPEAT_DAYS,
  arabicText,
  boxLine,
  breakVerse,
  dayNumber,
  englishText,
  pickVerse,
  recentKeys,
  recordPick,
  reference,
  themesFor,
  type PickInput,
  type VerseHistoryEntry,
} from '../pick';
import { VERSES } from '../verses';

const base: PickInput = {
  day: '2026-11-15',
  hour: 10,
  brainrotHigh: false,
  sleepGoal: false,
  streakBroken: false,
  dayComplete: false,
  history: [],
};

const addDays = (day: string, n: number) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
};
it('test helper adds calendar days', () => {
  expect(addDays('2026-11-15', 1)).toBe('2026-11-16');
  expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
});

describe('themesFor', () => {
  it('follows the user data in order', () => {
    expect(themesFor({ ...base, brainrotHigh: true })[0]).toBe('time');
    expect(themesFor({ ...base, hour: 21 })[0]).toBe('rest');
    expect(themesFor({ ...base, sleepGoal: true })[0]).toBe('rest');
    expect(themesFor({ ...base, streakBroken: true }).slice(0, 2)).toEqual(['patience', 'hope']);
    expect(themesFor({ ...base, dayComplete: true })[0]).toBe('gratitude');
    // High brainrot comes first, even late at night.
    expect(themesFor({ ...base, brainrotHigh: true, hour: 23 })[0]).toBe('time');
  });

  it('rotates by day otherwise and always lists every theme once', () => {
    const firsts = new Set<string>();
    for (let i = 0; i < 8; i++) {
      const list = themesFor({ ...base, day: addDays(base.day, i) });
      expect(new Set(list).size).toBe(8);
      firsts.add(list[0]);
    }
    expect(firsts.size).toBe(8);
  });
});

describe('pickVerse', () => {
  it('is deterministic for a day', () => {
    expect(pickVerse(base).key).toBe(pickVerse(base).key);
  });

  it('keeps the verse already picked today, whatever changed since', () => {
    const first = pickVerse(base);
    const history = recordPick([], base.day, first.key);
    const later = pickVerse({ ...base, hour: 22, brainrotHigh: true, history });
    expect(later.key).toBe(first.key);
  });

  it('picks from the theme the data points to', () => {
    expect(pickVerse({ ...base, brainrotHigh: true }).theme).toBe('time');
    expect(pickVerse({ ...base, hour: 22 }).theme).toBe('rest');
    expect(['patience', 'hope']).toContain(pickVerse({ ...base, streakBroken: true }).theme);
    expect(pickVerse({ ...base, dayComplete: true }).theme).toBe('gratitude');
  });

  it('never repeats a verse within 14 days, even with the same theme every day', () => {
    for (const ctx of [{}, { sleepGoal: true }, { brainrotHigh: true }, { hour: 22 }, { dayComplete: true }]) {
      let history: VerseHistoryEntry[] = [];
      const shown: string[] = [];
      for (let i = 0; i < 90; i++) {
        const day = addDays(base.day, i);
        const v = pickVerse({ ...base, ...ctx, day, history });
        shown.push(v.key);
        history = recordPick(history, day, v.key);
      }
      for (let i = 0; i < shown.length; i++) {
        const window = shown.slice(Math.max(0, i - (NO_REPEAT_DAYS - 1)), i);
        expect(window).not.toContain(shown[i]);
      }
    }
  });

  it('prefers the theme, then falls back when its verses were all shown recently', () => {
    const rest = VERSES.filter((v) => v.theme === 'rest');
    const history = rest.map((v, i) => ({ day: addDays(base.day, -(i + 1)), key: v.key }));
    const v = pickVerse({ ...base, hour: 22, history });
    expect(v.theme).not.toBe('rest');
    expect(rest.map((r) => r.key)).not.toContain(v.key);
  });
});

describe('history', () => {
  it('records one entry per day and trims old ones', () => {
    let h: VerseHistoryEntry[] = [];
    h = recordPick(h, '2026-01-01', 'a');
    h = recordPick(h, '2026-01-01', 'b');
    expect(h).toEqual([{ day: '2026-01-01', key: 'b' }]);
    h = recordPick(h, '2026-03-01', 'c');
    expect(h).toEqual([{ day: '2026-03-01', key: 'c' }]);
  });

  it('counts calendar days for the window', () => {
    expect(dayNumber('2026-11-16') - dayNumber('2026-11-15')).toBe(1);
    const recent = recentKeys(
      [
        { day: '2026-11-15', key: 'today' },
        { day: '2026-11-14', key: 'yesterday' },
        { day: '2026-11-02', key: 'thirteen' },
        { day: '2026-11-01', key: 'fourteen' },
      ],
      '2026-11-15',
    );
    expect([...recent].sort()).toEqual(['thirteen', 'yesterday']);
  });
});

describe('display helpers', () => {
  const asr = VERSES.find((v) => v.key === '103:1-3')!;

  it('formats the reference line', () => {
    expect(reference(asr)).toBe('Al-Asr 103:1-3');
  });

  it('joins ayat without changing any of them', () => {
    for (const v of VERSES) {
      const en = englishText(v);
      const ar = arabicText(v);
      for (const e of v.english) expect(en).toContain(e);
      for (const a of v.arabic) expect(ar).toContain(a);
    }
    expect(arabicText(asr)).toContain('۝٣');
  });

  it('gives the box its English line and reference', () => {
    expect(boxLine()).toBe(`${englishText(asr)}\nAl-Asr 103:1-3`);
  });

  it('gives a short calm verse after a break, fixed for the day', () => {
    const v = breakVerse('2026-11-15');
    expect(breakVerse('2026-11-15').key).toBe(v.key);
    expect(['calm', 'rest', 'hope', 'patience']).toContain(v.theme);
    expect(englishText(v).length).toBeLessThanOrEqual(140);
  });
});
