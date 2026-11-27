jest.mock('../../../../modules/accessibility-reader', () => ({ __esModule: true, default: {} }));
jest.mock('../../../db/settings', () => ({ kvGet: jest.fn(), kvSet: jest.fn() }));

import { checkReply } from '../../engine/guardrails';
import { explainVera } from '../../tools/explain';
import { getResearch } from '../../tools/research';
import type { ToolContext } from '../../types';
import { parseHits, searchKnowledge, setKbSearch, type KbHit } from '../cloud';

const ctx = {} as ToolContext;

const newStudy: KbHit = {
  docId: 'study_new_paper',
  kind: 'study',
  title: 'A newer paper',
  text: 'Passage',
  score: 0.8,
  meta: {
    entry_id: 'new_paper',
    source_id: 'smith2027',
    finding: 'Shorter feeds went with better sleep.',
    strength: 'emerging',
    strength_words: 'Early evidence.',
    caveat: 'One small study.',
    citation: 'Smith and others, Sleep 2027',
    year: 2027,
    url: 'https://doi.org/10.9999/sleep.2027.1',
    verified: true,
  },
};
const guide: KbHit = { docId: 'bedtime-guide', kind: 'article', title: 'A regular bedtime', text: 'Keep the same bedtime.', score: 0.7, meta: { source: 'Vera team' } };

afterEach(() => setKbSearch(null));

describe('parseHits', () => {
  test('keeps well-formed hits and drops the rest', () => {
    const hits = parseHits([newStudy, guide, { docId: 1 }, { ...guide, kind: 'blog' }, null]);
    expect(hits!.map((h) => h.docId)).toEqual(['study_new_paper', 'bedtime-guide']);
  });

  test('a study that is not verified or has no doi.org link is dropped', () => {
    expect(parseHits([{ ...newStudy, meta: { ...newStudy.meta, verified: false } }])).toEqual([]);
    expect(parseHits([{ ...newStudy, meta: { ...newStudy.meta, url: 'https://example.com' } }])).toEqual([]);
  });

  test('not a list: null', () => {
    expect(parseHits(undefined)).toBeNull();
  });
});

describe('searchKnowledge', () => {
  test('no searcher installed (tests, cloud off): null', async () => {
    expect(await searchKnowledge('sleep', ['study'], 3)).toBeNull();
  });

  test('a failing searcher never throws', async () => {
    setKbSearch(() => Promise.reject(new Error('offline')));
    expect(await searchKnowledge('sleep', ['study'], 3)).toBeNull();
  });
});

describe('get_research with the knowledge base', () => {
  test('cloud hits: study fields as before, a card row, articles marked as guides', async () => {
    const search = jest.fn().mockResolvedValue([newStudy, guide]);
    setKbSearch(search);
    const r = await getResearch.run({ question: 'does scrolling hurt sleep' }, ctx);
    expect(search).toHaveBeenCalledWith('does scrolling hurt sleep', ['study', 'article'], 3);
    expect(r.ok).toBe(true);
    const data = r.data as { results: Record<string, unknown>[]; from: string };
    expect(data.from).toBe('knowledge_base');
    expect(data.results[0]).toMatchObject({ id: 'new_paper', citation: 'Smith and others, Sleep 2027', url: 'https://doi.org/10.9999/sleep.2027.1', strength: 'emerging' });
    expect(data.results[1]).toMatchObject({ type: 'vera_guide', title: 'A regular bedtime' });
    expect(data.results[1]).not.toHaveProperty('strength');
    expect(r.cards).toEqual([
      { type: 'research', refs: [{ id: 'smith2027', short: 'Smith and others, Sleep 2027', finding: 'Shorter feeds went with better sleep.', url: 'https://doi.org/10.9999/sleep.2027.1' }] },
    ]);
  });

  test('cloud off, failing or empty: the on-phone library answers', async () => {
    for (const fn of [null, () => Promise.resolve(null), () => Promise.resolve([]), () => Promise.reject(new Error('x'))]) {
      setKbSearch(fn as never);
      const r = await getResearch.run({ question: 'is brainrot real' }, ctx);
      expect(r.ok).toBe(true);
      expect((r.data as { from?: string }).from).toBeUndefined();
    }
  });
});

describe('explain_vera with the knowledge base', () => {
  test('app hits become guide topics with where to find them', async () => {
    setKbSearch(() => Promise.resolve([{ docId: 'app_privacy', kind: 'app', title: 'What stays on your phone', text: 'Captions stay here.', score: 0.9, meta: { entry_id: 'privacy', where: 'Settings, Privacy' } }]));
    const r = await explainVera.run({ question: 'do my videos leave my phone' }, ctx);
    expect(r.data).toEqual({ topics: [{ id: 'privacy', title: 'What stays on your phone', answer: 'Captions stay here.', where: 'Settings, Privacy' }], from: 'knowledge_base' });
  });
});

describe('guardrails and knowledge-base studies', () => {
  test('a link the knowledge base returned is allowed, with its year', () => {
    const g = checkReply('Smith and others, Sleep 2027 found a link (https://doi.org/10.9999/sleep.2027.1).', [], [{ url: 'https://doi.org/10.9999/sleep.2027.1', year: 2027 }]);
    expect(g.ok).toBe(true);
  });

  test('any other link is still refused', () => {
    const g = checkReply('See https://doi.org/10.1234/other.', [], [{ url: 'https://doi.org/10.9999/sleep.2027.1', year: 2027 }]);
    expect(g).toEqual({ ok: false, reason: 'link: https://doi.org/10.1234/other.' });
  });

  test('a non-doi url passed as a ref is ignored', () => {
    expect(checkReply('See https://example.com.', [], [{ url: 'https://example.com' }]).ok).toBe(false);
  });
});
