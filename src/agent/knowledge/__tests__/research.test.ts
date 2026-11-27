jest.mock('../../../db/settings', () => ({}));

import { readFileSync } from 'fs';
import { join } from 'path';

import { checkReply, collectNumbers } from '../../engine/guardrails';
import { REFERENCES } from '../../../research/references';
import { findResearch, getResearch, NO_STUDY, researchData } from '../../tools/research';
import { isLibraryLink, RESEARCH, RESEARCH_SOURCES, RESEARCH_TOPICS, STRENGTH_WORDS } from '../research';

const ROOT = join(__dirname, '..', '..', '..', '..');
const VERIFICATION = readFileSync(join(ROOT, 'research', 'VERIFICATION.md'), 'utf8');

/** Status column of the VERIFICATION.md Table 1 row that links this DOI, or null. */
function verificationStatus(doi: string): string | null {
  const row = VERIFICATION.split('\n').find((l) => l.startsWith('|') && l.includes(`(https://doi.org/${doi})`));
  if (!row) return null;
  return row.split('|').map((c) => c.trim())[4] ?? null;
}

const REF_DOIS = new Set(Object.values(REFERENCES).map((r) => r.doi));

describe('research library: sources', () => {
  it('links every source through doi.org, to a DOI in references.ts or verified in VERIFICATION.md', () => {
    for (const s of Object.values(RESEARCH_SOURCES)) {
      if (REF_DOIS.has(s.doi)) {
        const known = REFERENCES[s.id as keyof typeof REFERENCES];
        expect(known).toBeDefined();
        expect(s.short).toBe(known.cite);
        expect(s.year).toBe(known.year);
        continue;
      }
      // The paper and DOI were checked on doi.org and Crossref; "mismatch" only means wrong given
      // names in references.bib. "no DOI in bib" (the Chen preprint) is not allowed.
      expect([s.id, verificationStatus(s.doi)]).toEqual([s.id, expect.stringMatching(/^(verified|mismatch)$/)]);
      expect(s.id in REFERENCES).toBe(false);
    }
    for (const e of RESEARCH) {
      const r = researchData(e);
      expect(r.url).toMatch(/^https:\/\/doi\.org\/10\.\d{4,5}\//);
      expect(isLibraryLink(r.url)).toBe(true);
    }
  });

  it('leaves out the preprint and unverified papers', () => {
    const dois = Object.values(RESEARCH_SOURCES).map((s) => s.doi);
    expect(dois).not.toContain('10.64898/2026.10.07.757368'); // Chen 2026, bioRxiv preprint
    expect(dois).not.toContain('10.1521/jscp.2018.37.10.751'); // Hunt 2018, numbers not re-checked
    expect(dois).not.toContain('10.1101/2025.08.27.25334540'); // Arouch 2025, medRxiv, not verified
    expect(isLibraryLink('https://doi.org/10.64898/2026.10.07.757368')).toBe(false);
  });

  it('cites every source the app already cites', () => {
    const used = new Set(Object.keys(RESEARCH_SOURCES));
    for (const id of Object.keys(REFERENCES)) expect(used.has(id)).toBe(true);
  });
});

describe('research library: wording', () => {
  it('has unique ids, a strength, one caveat and a feature for every entry', () => {
    expect(new Set(RESEARCH.map((e) => e.id)).size).toBe(RESEARCH.length);
    for (const e of RESEARCH) {
      expect(Object.keys(STRENGTH_WORDS)).toContain(e.strength);
      for (const text of [e.finding, e.caveat, e.feature]) {
        expect(text.length).toBeGreaterThan(10);
        expect(text).toMatch(/[.]$/);
        expect(text).not.toMatch(/[—–]/);
      }
      expect(e.sources.length).toBeGreaterThan(0);
      expect(e.topics.length).toBeGreaterThan(0);
    }
  });

  it('never says "causes" in correlational entries, and never claims brain training', () => {
    for (const e of RESEARCH) {
      const all = [e.finding, e.caveat, e.feature, e.myth ?? ''].join(' ');
      expect(all).not.toMatch(/brain training|rewire|boosts? your iq/i);
      if (e.strength === 'correlational') {
        expect([e.id, e.finding]).not.toEqual([e.id, expect.stringMatching(/\bcaus/i)]);
        expect([e.id, e.feature]).not.toEqual([e.id, expect.stringMatching(/\bcaus/i)]);
        expect([e.id, e.finding]).toEqual([e.id, expect.stringMatching(/\b(link|linked|links|went with)\b/)]);
      }
    }
  });

  it('includes the myths Lumi must correct', () => {
    const byId = Object.fromEntries(RESEARCH.map((e) => [e.id, e]));
    for (const id of ['myth_universal_threshold', 'myth_blue_light', 'myth_total_screen_time', 'myth_detox']) {
      expect(byId[id].myth).toBeTruthy();
    }
    expect(byId.myth_universal_threshold.strength).toBe('unsupported');
    expect(byId.myth_blue_light.strength).toBe('unsupported');
  });

  it('passes the reply guardrails when Lumi repeats it word for word', () => {
    for (const e of RESEARCH) {
      const data = researchData(e);
      for (const text of [e.finding, e.caveat, e.feature]) {
        const g = checkReply(text, collectNumbers(data));
        expect([e.id, g.ok ? 'ok' : (g as { reason: string }).reason]).toEqual([e.id, 'ok']);
      }
    }
  });

  it('covers every topic in the enum', () => {
    for (const topic of RESEARCH_TOPICS) expect(RESEARCH.some((e) => e.topics.includes(topic))).toBe(true);
  });
});

describe('research library: questions', () => {
  const CASES: [string, string][] = [
    ['Is brainrot real?', 'nguyen_attention'],
    ['is brain rot actually real or just a meme', 'nguyen_attention'],
    ['Does scrolling hurt my attention?', 'nguyen_attention'],
    ['Why does Vera say 10 minutes?', 'chiossi_10_minutes'],
    ['why is the brainrot limit ten minutes', 'chiossi_10_minutes'],
    ['Is blue light the problem?', 'myth_blue_light'],
    ['should I use night mode for sleep', 'myth_blue_light'],
    ['Do streaks work?', 'johnson_gamification'],
    ['How long does a habit take to form?', 'lally_66_days'],
    ['is it 21 days to build a habit', 'lally_66_days'],
    ['I missed a day, did I ruin my progress?', 'lally_missed_day'],
    ['How much short video a day is safe?', 'myth_universal_threshold'],
    ['Is screen time bad for you?', 'myth_total_screen_time'],
    ['Should I do a digital detox?', 'myth_detox'],
    ['Is using my phone in bed bad for sleep?', 'kheirinejad_in_bed'],
    ['Do I really need 10000 steps?', 'paluch_ding_steps'],
    ['how many hours of sleep do I need', 'watson_seven_hours'],
    ['does going to bed at the same time matter', 'windred_regularity'],
    ['Does breathing actually help with stress?', 'breaks_breathe'],
    ['why is there a block game', 'breaks_oasis_cravings'],
    ['I keep losing control and can not stop scrolling', 'tang_problematic_use'],
    ['do I scroll because im bored', 'tang_boredom_loneliness'],
    ['is passive scrolling worse than messaging friends', 'verduyn_passive_active'],
    ['I was sad when I lost my streak', 'ingalls_streak_loss'],
    ['does an if then plan help me follow through', 'gollwitzer_if_then'],
    ['I am sitting all day at my desk', 'dunstan_sitting_breaks'],
  ];

  it.each(CASES)('%s -> %s', (question, id) => {
    const ids = findResearch(question, null).map((e) => e.id);
    expect(ids).toContain(id);
    expect(ids.length).toBeLessThanOrEqual(3);
  });

  it('puts the main answer first for the core questions', () => {
    expect(findResearch('Why does Vera say 10 minutes?', null)[0].id).toBe('chiossi_10_minutes');
    expect(findResearch('Is blue light the problem?', null)[0].id).toBe('myth_blue_light');
    expect(findResearch('How long does a habit take to form?', null)[0].id).toBe('lally_66_days');
    expect(findResearch('Do streaks work?', null)[0].id).toBe('johnson_gamification');
  });

  it.each(['What is the capital of France?', 'Is coffee bad for me?', 'Does creatine build muscle?', 'Tell me about black holes'])(
    'has nothing for %s',
    (question) => {
      expect(findResearch(question, null)).toEqual([]);
    },
  );

  it('answers a topic alone', () => {
    expect(findResearch(null, 'blue_light').map((e) => e.id)).toEqual(['myth_blue_light']);
    expect(findResearch(null, 'breaks').length).toBe(3);
  });
});

describe('get_research tool', () => {
  it('returns entries as data and a research card', async () => {
    const r = await getResearch.run({ question: 'is brainrot real?' }, {} as never);
    expect(r.ok).toBe(true);
    const results = (r.data as { results: ReturnType<typeof researchData>[] }).results;
    expect(results.length).toBeGreaterThan(0);
    for (const x of results) {
      expect(x).toEqual(
        expect.objectContaining({ finding: expect.any(String), strength: expect.any(String), caveat: expect.any(String), citation: expect.any(String) }),
      );
      expect(x.url).toMatch(/^https:\/\/doi\.org\//);
    }
    const card = r.cards?.[0];
    expect(card?.type).toBe('research');
    if (card?.type === 'research') {
      expect(new Set(card.refs.map((x) => x.id)).size).toBe(card.refs.length);
      for (const ref of card.refs) expect(isLibraryLink(ref.url)).toBe(true);
    }
  });

  it('says honestly when nothing covers it', async () => {
    const r = await getResearch.run({ question: 'does creatine build muscle?' }, {} as never);
    expect(r.ok).toBe(false);
    expect(r.error).toContain(NO_STUDY);
  });

  it('needs a question or a known topic', async () => {
    expect((await getResearch.run({}, {} as never)).ok).toBe(false);
    expect((await getResearch.run({ topic: 'astrology' }, {} as never)).ok).toBe(false);
    expect((await getResearch.run({ topic: 'sleep_phone' }, {} as never)).ok).toBe(true);
  });
});
