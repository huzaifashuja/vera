import { levelFor, makeRound, suggestBreaks, type BreakContext, type BreakRecord } from '../engine';

const base: BreakContext = {
  now: Date.UTC(2026, 10, 14, 15),
  hour: 15,
  sessionRotMin: 0,
  sessionMin: 0,
  rotLimit: 10,
  todayRotMin: 0,
  todayVideos: 0,
  videoLimit: 50,
  todayScreenMin: 30,
  screenLimit: 90,
  goals: [],
  history: [],
};
const rec = (game: BreakRecord['game'], completed: boolean, score: number | null = 1): BreakRecord => ({
  game,
  startedAt: 0,
  durationS: 120,
  completed,
  level: 2,
  score,
});

describe('break suggestions', () => {
  test('over the brainrot limit: the block puzzle comes first, with the reason', () => {
    const [top] = suggestBreaks({ ...base, sessionRotMin: 14, sessionMin: 6 });
    expect(top.id).toBe('oasis_blocks');
    expect(top.reasons[0]).toEqual({ key: 'rot_over_limit', value: 14 });
  });

  test('a long still session: the stretch break comes first', () => {
    expect(suggestBreaks({ ...base, sessionMin: 25 })[0].id).toBe('stretch');
  });

  test('late at night: breathing comes first and the puzzle drops', () => {
    const day = suggestBreaks({ ...base, sessionRotMin: 14 });
    const night = suggestBreaks({ ...base, hour: 23, sessionRotMin: 14 });
    expect(day[0].id).toBe('oasis_blocks');
    expect(night[0].id).toBe('breathe');
    const score = (list: typeof night, id: string) => list.find((s) => s.id === id)!.score;
    expect(score(night, 'oasis_blocks')).toBeLessThan(score(day, 'oasis_blocks'));
  });

  test('a break the user always quits falls behind one they finish', () => {
    const history = [rec('find_suki', false), rec('find_suki', false), rec('breathe', true), rec('breathe', true)];
    const out = suggestBreaks({ ...base, history }).map((s) => s.id);
    expect(out.indexOf('breathe')).toBeLessThan(out.indexOf('find_suki'));
  });

  test('the same break is not suggested twice in a row when others are close', () => {
    const history = [rec('breathe', true)];
    expect(suggestBreaks({ ...base, history })[0].id).not.toBe('breathe');
  });
});

describe('adaptive level', () => {
  test('steps up after good rounds and down after quits, within 1 to 10', () => {
    expect(levelFor('oasis_blocks', [], 15)).toBe(2);
    const good = Array.from({ length: 12 }, () => rec('oasis_blocks', true, 0.9));
    expect(levelFor('oasis_blocks', good, 15)).toBe(10);
    const quits = Array.from({ length: 5 }, () => rec('oasis_blocks', false));
    expect(levelFor('oasis_blocks', quits, 15)).toBe(1);
  });

  test('easier at night, except breathing', () => {
    const good = Array.from({ length: 4 }, () => rec('oasis_blocks', true, 0.9));
    expect(levelFor('oasis_blocks', good, 23)).toBe(levelFor('oasis_blocks', good, 15) - 2);
    expect(levelFor('breathe', [], 23)).toBe(2);
  });
});

describe('rounds', () => {
  const ctx = { hour: 15, history: [] };

  test('every seed gives a different puzzle, the same seed the same one', () => {
    const a = makeRound('oasis_blocks', 3, 1, ctx);
    const b = makeRound('oasis_blocks', 3, 2, ctx);
    expect(JSON.stringify(a)).not.toBe(JSON.stringify(b));
    expect(JSON.stringify(makeRound('oasis_blocks', 3, 1, ctx))).toBe(JSON.stringify(a));
  });

  test('higher levels mean a bigger grid and more rows to clear', () => {
    const easy = makeRound('oasis_blocks', 1, 7, ctx);
    const hard = makeRound('oasis_blocks', 9, 7, ctx);
    if (easy.kind !== 'oasis_blocks' || hard.kind !== 'oasis_blocks') throw new Error('kind');
    expect(hard.size).toBeGreaterThan(easy.size);
    expect(hard.target).toBeGreaterThan(easy.target);
    expect(easy.timeLimitS).toBe(180);
  });

  test('breathing keeps six breaths a minute', () => {
    const r = makeRound('breathe', 4, 3, ctx);
    if (r.kind !== 'breathe') throw new Error('kind');
    expect(60 / (r.inhaleS + r.exhaleS)).toBe(6);
  });

  test('find-the-camel always hides Suki, with items spread apart', () => {
    const r = makeRound('find_suki', 8, 11, ctx);
    if (r.kind !== 'find_suki') throw new Error('kind');
    expect(r.items.some((i) => i.id === 'suki')).toBe(true);
    for (const a of r.items) for (const b of r.items) if (a !== b) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(18);
  });

  test('night stretches stay gentle', () => {
    for (let seed = 0; seed < 20; seed++) {
      const r = makeRound('stretch', 2, seed, { hour: 23, history: [] });
      if (r.kind !== 'stretch') throw new Error('kind');
      expect(r.stretches).toHaveLength(3);
      expect(r.stretches.map((s) => s.id)).not.toContain('forward_fold');
    }
  });
});
