jest.mock('../../../../modules/accessibility-reader', () => ({
  __esModule: true,
  default: { getDailyAggregates: jest.fn(), getSessionStatus: jest.fn(), setConfig: jest.fn() },
}));
jest.mock('../../../db/streak', () => ({ recomputeStreak: jest.fn() }));
jest.mock('../../../db/breaks', () => ({ recentBreaks: jest.fn(async () => []) }));

import AccessibilityReader, { type DailyAggregate } from '../../../../modules/accessibility-reader';
import { REFERENCES } from '../../../research/references';
import { recentBreaks } from '../../../db/breaks';
import { recomputeStreak } from '../../../db/streak';
import { t } from '../../../i18n';
import { suggestBreak } from '../breaks';
import { APP_FINDINGS, getResearch, RESEARCH_TOPICS } from '../research';
import { getStreak } from '../streak';
import { getUsage } from '../usage';
import { makeCtx, streakResult } from './helpers';

const native = jest.mocked(AccessibilityReader);

/** An aggregate with text fields that must never reach a tool result. */
function agg(day: string, minutes: number, reels: number, rot: number): DailyAggregate {
  return {
    day,
    categoryMinutes: { comedy: minutes } as never,
    toneMinutes: { brainrot: rot },
    nudges: {},
    flags: { rot: { minutes: rot, reels: 3 } },
    screenTime: {},
    totalTargetMinutes: minutes,
    reels,
    texts: ['SECRET CAPTION'],
    ocrTexts: ['SECRET OCR'],
    title: 'SECRET TITLE',
  } as unknown as DailyAggregate;
}

beforeEach(() => {
  jest.clearAllMocks();
  native.getSessionStatus.mockResolvedValue({ active: false, brainrotMinutes: 0, sessionMinutes: 0, lastVideoAt: 0 });
});

describe('get_usage', () => {
  it('returns a week per day, totals and the change against the week before', async () => {
    native.getDailyAggregates.mockResolvedValue([
      agg('2026-11-12', 50, 40, 10), // previous week
      agg('2026-11-19', 30.4, 20, 5.2),
      agg('2026-11-25', 20, 10, 4),
    ]);
    const r = await getUsage.run({ range: 'week' }, makeCtx());
    expect(native.getDailyAggregates).toHaveBeenCalledWith('2026-11-12', '2026-11-25');
    expect(r.ok).toBe(true);
    const data = r.data as any;
    expect(data.days).toHaveLength(7);
    expect(data.days[0]).toEqual({ day: '2026-11-19', videoMinutes: 30, videos: 20, brainrotMinutes: 5 });
    expect(data.totals).toEqual({ videoMinutes: 50, videos: 30, brainrotMinutes: 9 });
    expect(data.previous).toEqual({ videoMinutes: 50, videos: 40, brainrotMinutes: 10 });
    expect(data.change).toEqual({ videoMinutes: 0, videos: -10, brainrotMinutes: -1 });
    expect(r.cards?.map((c) => c.type)).toEqual(['usage', 'split']);
    expect(r.cards?.[1]).toMatchObject({ parts: [{ label: 'Brainrot', value: 9 }, { label: 'Other videos', value: 41 }] });
  });

  it('never leaks text fields from the aggregates', async () => {
    native.getDailyAggregates.mockResolvedValue([agg('2026-11-25', 20, 10, 4)]);
    for (const range of ['today', 'week', 'two_weeks']) {
      const out = JSON.stringify(await getUsage.run({ range }, makeCtx()));
      expect(out).not.toMatch(/SECRET|comedy/);
    }
  });

  it('reports no change against an empty period, and no cards without data', async () => {
    native.getDailyAggregates.mockResolvedValue([]);
    const r = await getUsage.run({ range: 'today' }, makeCtx());
    expect(r.data).toMatchObject({ hasData: false, previous: null, change: null });
    expect(r.cards).toEqual([]);
  });

  it('validates the range and survives a native failure', async () => {
    expect((await getUsage.run({ range: 'month' }, makeCtx())).ok).toBe(false);
    expect((await getUsage.run({}, makeCtx())).ok).toBe(false);
    native.getDailyAggregates.mockRejectedValue(new Error('x'));
    expect((await getUsage.run({ range: 'week' }, makeCtx())).ok).toBe(false);
  });
});

describe('get_streak', () => {
  it('returns the streak and a streak card', async () => {
    jest.mocked(recomputeStreak).mockResolvedValue(streakResult() as never);
    const r = await getStreak.run({}, makeCtx());
    expect(r.data).toEqual({ current: 4, longest: 9, freezes: 1, status: 'active', todayDone: false, nextMilestone: 7 });
    expect(r.cards).toEqual([{ type: 'streak', current: 4, longest: 9, freezes: 1 }]);
  });

  it('adds the repair window when paused', async () => {
    jest.mocked(recomputeStreak).mockResolvedValue(
      streakResult({ current: 0, status: 'paused', pausedStreak: 6, repairUntilDay: '2026-11-26' }) as never,
    );
    expect((await getStreak.run({}, makeCtx())).data).toMatchObject({ pausedStreak: 6, repairUntil: '2026-11-26' });
  });
});

describe('suggest_break', () => {
  it('picks from the engine with a measured reason, the level and a break card', async () => {
    native.getDailyAggregates.mockResolvedValue([agg('2026-11-25', 20, 10, 4)]);
    native.getSessionStatus.mockResolvedValue({ active: true, brainrotMinutes: 12, sessionMinutes: 14, lastVideoAt: 1 });
    jest.mocked(recentBreaks).mockResolvedValue([]);
    const r = await suggestBreak.run({}, makeCtx());
    expect(r.ok).toBe(true);
    const d = r.data as any;
    expect(d.id).toBe('oasis_blocks');
    expect(d.level).toBe(2);
    expect(d.reason).toBe('12 brainrot minutes this session');
    expect(r.cards).toEqual([{ type: 'break', id: 'oasis_blocks', title: t.breaks.names.oasis_blocks.title, minutes: 3, reason: d.reason }]);
  });

  it('follows the need the user named', async () => {
    native.getDailyAggregates.mockResolvedValue([]);
    const r = await suggestBreak.run({ reason: 'stress' }, makeCtx());
    expect(r.data).toMatchObject({ id: 'breathe', reason: 'For a calmer moment' });
    expect((await suggestBreak.run({ reason: 'homework' }, makeCtx())).ok).toBe(false);
  });
});

describe('get_research', () => {
  it('answers every topic with library entries, the citation and a DOI link', async () => {
    for (const topic of RESEARCH_TOPICS) {
      const r = await getResearch.run({ topic }, makeCtx());
      expect(r.ok).toBe(true);
      const results = (r.data as any).results as { citation: string; url: string; finding: string }[];
      expect(results.length).toBeGreaterThan(0);
      for (const x of results) {
        expect(x.url).toMatch(/^https:\/\/doi\.org\//);
        expect(x.finding).not.toMatch(/[—–]/);
      }
      expect(r.cards?.[0].type).toBe('research');
    }
  });

  it("keeps the app's own citations for studies in references.ts", async () => {
    const r = await getResearch.run({ topic: 'short_video_attention' }, makeCtx());
    const card = r.cards?.[0];
    if (card?.type !== 'research') throw new Error('no research card');
    for (const ref of card.refs) {
      const known = REFERENCES[ref.id as keyof typeof REFERENCES];
      expect(known).toBeDefined();
      expect(ref.short).toBe(known.cite);
      expect(ref.url).toBe(`https://doi.org/${known.doi}`);
    }
  });

  it('uses the same wording the app shows', () => {
    expect(t.insights.brainrot.why).toContain(APP_FINDINGS.chiossi2023!);
    expect(t.insights.brainrot.why).toContain(APP_FINDINGS.nguyen2025!);
    // In the app this sentence goes on ("..., so roughly 8 min later to sleep.").
    expect(t.insights.brainrot.inBed(10, 8)).toContain(APP_FINDINGS.kheirinejad2022!.replace(/\.$/, ''));
  });

  it('has nothing on topics or questions without verified studies', async () => {
    expect((await getResearch.run({ topic: 'diet_supplements' }, makeCtx())).ok).toBe(false);
    const r = await getResearch.run({ question: 'what is the capital of France?' }, makeCtx());
    expect(r.ok).toBe(false);
    expect(r.error).toContain('No verified study');
  });
});
