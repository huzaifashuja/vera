import { breaks as s } from '../../i18n/breaks';
import { BREAK_IDS } from '../catalog';
import { STRETCHES, makeRound, type BreakRecord, type ReasonKey } from '../engine';
import {
  BREATHE_LEAD_MS,
  breathAt,
  breatheTotalMs,
  durationText,
  holdLeftS,
  nextLevel,
  reasonText,
  resultLine,
  roundGoal,
  scoreCount,
  scoreLine,
  stretchScore,
} from '../ui/present';

const ctx = { hour: 15, history: [] as BreakRecord[] };
const rec = (over: Partial<BreakRecord> = {}): BreakRecord => ({
  game: 'oasis_blocks',
  startedAt: 0,
  durationS: 120,
  completed: true,
  level: 2,
  score: 1,
  ...over,
});

describe('reason sentences', () => {
  test('carry the measured number', () => {
    expect(reasonText({ key: 'rot_over_limit', value: 14 })).toBe('14 brainrot minutes this session');
    expect(reasonText({ key: 'rot_over_limit', value: 1 })).toBe('1 brainrot minute this session');
    expect(reasonText({ key: 'many_videos', value: 42 })).toBe('42 videos today');
  });

  test('every reason key has a sentence, with or without a number, and never an invented one', () => {
    const keys: ReasonKey[] = [
      'rot_over_limit',
      'many_videos',
      'long_session',
      'screen_high',
      'late_night',
      'sleep_goal',
      'tired_attention',
      'you_finish_it',
      'new_for_you',
    ];
    for (const key of keys) {
      const bare = reasonText({ key });
      expect(bare.length).toBeGreaterThan(0);
      expect(bare).not.toMatch(/\d/);
    }
  });
});

describe('strings follow the house rules', () => {
  const all: string[] = [];
  const walk = (v: unknown) => {
    if (typeof v === 'string') all.push(v);
    else if (typeof v === 'function') {
      for (const args of [[3, 5], [1, 1], [undefined]]) all.push(String((v as (...a: unknown[]) => unknown)(...args)));
    } else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') Object.values(v).forEach(walk);
  };
  walk(s);

  test('no exclamation marks, em dashes, middle dots or brain training', () => {
    for (const str of all) {
      expect(str).not.toMatch(/[!—·•]/);
      expect(str.toLowerCase()).not.toMatch(/brain training|boost/);
    }
  });

  test('every stretch id and every break id has words', () => {
    for (const id of STRETCHES) expect(s.stretch.items[id].name.length).toBeGreaterThan(0);
    for (const id of BREAK_IDS) {
      expect(s.names[id].title.length).toBeGreaterThan(0);
      expect(s.result.done[id].length).toBeGreaterThan(0);
    }
  });
});

describe('scores in plain words', () => {
  test('oasis counts rows of the target', () => {
    const round = makeRound('oasis_blocks', 4, 1, ctx);
    if (round.kind !== 'oasis_blocks') throw new Error('kind');
    expect(scoreCount(round, 0.5)).toEqual({ done: Math.round(round.target / 2), total: round.target });
    expect(scoreLine(round, 1)).toBe(`Cleared ${round.target} of ${round.target} rows`);
  });

  test('stretch and breathe count their own units', () => {
    const st = makeRound('stretch', 2, 7, ctx);
    expect(scoreLine(st, 2 / 3)).toBe('2 of 3 stretches done');
    const br = makeRound('breathe', 2, 7, ctx);
    if (br.kind !== 'breathe') throw new Error('kind');
    expect(scoreLine(br, 1)).toBe(`${br.breaths} of ${br.breaths} slow breaths`);
  });

  test('no score, or nothing done, gives no line (never "0 of 3")', () => {
    const st = makeRound('stretch', 2, 7, ctx);
    expect(scoreLine(st, null)).toBeNull();
    expect(scoreLine(st, 0)).toBeNull();
  });

  test('scores outside 0..1 are clamped', () => {
    const st = makeRound('stretch', 2, 7, ctx);
    expect(scoreCount(st, 1.5)).toEqual({ done: 3, total: 3 });
  });
});

describe('next level', () => {
  test('a good round steps up: harder for puzzles, longer for breathing', () => {
    expect(nextLevel('oasis_blocks', 2, [], rec(), 15)).toEqual({ next: 3, change: 'harder' });
    expect(nextLevel('breathe', 2, [], rec({ game: 'breathe' }), 15)).toEqual({ next: 3, change: 'longer' });
  });

  test('a quit steps down, gently', () => {
    expect(nextLevel('stretch', 2, [], rec({ game: 'stretch', completed: false, score: null }), 15).change).toBe('gentler');
  });

  test('a middling round holds', () => {
    expect(nextLevel('find_suki', 2, [], rec({ game: 'find_suki', score: 0.4 }), 15)).toEqual({ next: 2, change: 'same' });
  });
});

describe('result words', () => {
  test('duration reads naturally', () => {
    expect(durationText(40)).toBe('40 seconds');
    expect(durationText(60)).toBe('1 minute');
    expect(durationText(100)).toBe('1 minute 40 seconds');
    expect(durationText(-3)).toBe('0 seconds');
  });

  test('one-liners vary by seed and quits get kind words', () => {
    const a = resultLine('breathe', true, 0);
    const b = resultLine('breathe', true, 1);
    expect(a).not.toBe(b);
    expect(s.result.quit).toContain(resultLine('breathe', false, 5));
  });
});

describe('breathing timeline', () => {
  const round = { breaths: 3, inhaleS: 4, exhaleS: 6 };

  test('settles in, then breathes in for 4 s and out for 6 s', () => {
    expect(breathAt(round, 0).phase).toBe('ready');
    expect(breathAt(round, BREATHE_LEAD_MS)).toMatchObject({ phase: 'in', breath: 1, phaseLeftMs: 4000 });
    expect(breathAt(round, BREATHE_LEAD_MS + 3999).phase).toBe('in');
    expect(breathAt(round, BREATHE_LEAD_MS + 4000)).toMatchObject({ phase: 'out', breath: 1, phaseLeftMs: 6000 });
    expect(breathAt(round, BREATHE_LEAD_MS + 10_000)).toMatchObject({ phase: 'in', breath: 2 });
  });

  test('ends after the last exhale: six breaths a minute', () => {
    const total = breatheTotalMs(round);
    expect(total).toBe(BREATHE_LEAD_MS + 30_000);
    expect(breathAt(round, total - 1)).toMatchObject({ phase: 'out', breath: 3 });
    expect(breathAt(round, total).phase).toBe('done');
  });
});

describe('stretch countdown', () => {
  test('counts whole seconds down to zero', () => {
    expect(holdLeftS(30, 0)).toBe(30);
    expect(holdLeftS(30, 500)).toBe(30);
    expect(holdLeftS(30, 29_001)).toBe(1);
    expect(holdLeftS(30, 31_000)).toBe(0);
  });

  test('score is the share held to the end', () => {
    expect(stretchScore(2, 3)).toBeCloseTo(2 / 3);
    expect(stretchScore(0, 0)).toBe(0);
  });
});

describe('intro: the round goal', () => {
  test('comes from the round itself, for every break', () => {
    for (const id of BREAK_IDS) {
      const round = makeRound(id, 3, 42, ctx);
      const line = roundGoal(round);
      expect(line.length).toBeGreaterThan(10);
      expect(line).not.toMatch(/\u2014/);
    }
  });

  test('names the numbers of this round', () => {
    const oasis = makeRound('oasis_blocks', 4, 1, ctx);
    if (oasis.kind !== 'oasis_blocks') throw new Error('kind');
    expect(roundGoal(oasis)).toBe(`Clear ${oasis.target} lines within 3 minutes.`);
    const find = makeRound('find_suki', 2, 1, ctx);
    if (find.kind !== 'find_suki') throw new Error('kind');
    expect(roundGoal(find)).toBe(`Find ${find.items.length} things, Lumi among them, within 1 minute.`);
    const stretch = makeRound('stretch', 1, 7, ctx);
    if (stretch.kind !== 'stretch') throw new Error('kind');
    expect(roundGoal(stretch)).toMatch(/^3 stretches, held for 20 seconds each: .+, .+ and .+\.$/);
  });

  test('every break has steps to read before it starts', () => {
    for (const id of BREAK_IDS) expect(s.intro.steps[id].length).toBeGreaterThanOrEqual(3);
  });
});
