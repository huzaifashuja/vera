import { metaNum, metaStr, searchKnowledge, type KbHit } from '../knowledge/cloud';
import { rank, questionArg } from '../knowledge/match';
import {
  APP_FINDINGS,
  doiLink,
  RESEARCH,
  RESEARCH_TOPICS,
  STRENGTH_WORDS,
  type ResearchEntry,
  type ResearchTopic,
} from '../knowledge/research';
import type { ToolDef, ToolResult } from '../types';

export { APP_FINDINGS, RESEARCH_TOPICS, type ResearchTopic };

/** At most this many entries per answer. */
export const MAX_RESEARCH_RESULTS = 3;

export const NO_STUDY = "No verified study in Vera's library covers that.";

/** What the model reads for one entry: short strings only. */
export function researchData(e: ResearchEntry) {
  const [main, ...more] = e.sources;
  return {
    id: e.id,
    ...(e.myth ? { myth: e.myth } : {}),
    finding: e.finding,
    strength: e.strength,
    strength_words: STRENGTH_WORDS[e.strength],
    caveat: e.caveat,
    citation: main.short,
    year: main.year,
    url: doiLink(main.doi),
    ...(more.length ? { also: more.map((s) => s.short) } : {}),
    vera_feature: e.feature,
  };
}

/**
 * A knowledge-base search result as tool output. Studies read like researchData (same fields, so
 * the prompt rules apply unchanged) and get a card row; articles are Vera's own guides, marked so
 * Lumi never presents them as studies.
 */
export function fromHits(hits: KbHit[]): ToolResult {
  const results = hits.map((h) =>
    h.kind === 'study'
      ? {
          id: metaStr(h, 'entry_id') ?? h.docId,
          ...(metaStr(h, 'myth') ? { myth: metaStr(h, 'myth') } : {}),
          finding: metaStr(h, 'finding') ?? h.text,
          strength: metaStr(h, 'strength'),
          strength_words: metaStr(h, 'strength_words'),
          caveat: metaStr(h, 'caveat'),
          citation: metaStr(h, 'citation'),
          year: metaNum(h, 'year'),
          url: metaStr(h, 'url'),
          ...(Array.isArray(h.meta.also) ? { also: h.meta.also } : {}),
          ...(metaStr(h, 'vera_feature') ? { vera_feature: metaStr(h, 'vera_feature') } : {}),
        }
      : {
          id: h.docId,
          type: 'vera_guide',
          note: "From Vera's own guides, not a study: do not call it research or give it a strength.",
          title: h.title,
          text: h.text,
          ...(metaStr(h, 'source') ? { source: metaStr(h, 'source') } : {}),
        },
  );
  const studies = hits.filter((h) => h.kind === 'study');
  const refs = studies
    .map((h) => ({
      id: metaStr(h, 'source_id') ?? h.docId,
      short: metaStr(h, 'citation') ?? h.title,
      finding: metaStr(h, 'finding') ?? h.text,
      url: metaStr(h, 'url') ?? '',
    }))
    .filter((r, i, all) => r.url && all.findIndex((o) => o.id === r.id) === i);
  return { ok: true, data: { results, from: 'knowledge_base' }, ...(refs.length ? { cards: [{ type: 'research', refs }] } : {}) };
}

/** Entries for a question and/or topic, best first (empty when nothing in the library fits). */
export function findResearch(question: string | null, topic: ResearchTopic | null): ResearchEntry[] {
  return rank(RESEARCH, question, topic, MAX_RESEARCH_RESULTS);
}

export const getResearch: ToolDef = {
  name: 'get_research',
  description:
    "Vera's knowledge base of verified studies (each checked on doi.org) and Vera's own guides. Call it for any science question: is brainrot real, scrolling and attention or sleep, why the 10 minute brainrot limit, blue light, screen time, detox, streaks, habits, steps, sleep, breaks. Pass the user's question in their words, and a topic if one fits. Returns up to 3 results: finding, strength, one caveat, citation and doi.org link, and the Vera feature it explains. Answer only from what it returns; say the strength and the caveat. A vera_guide result is not a study: never call it research. If ok is false, say Vera has no verified study on that; do not guess.",
  parameters: {
    type: 'object',
    properties: {
      question: { type: 'string', description: "The user's question, in their words." },
      topic: { type: 'string', description: 'Optional topic, if one clearly fits.', enum: [...RESEARCH_TOPICS] },
    },
  },
  kind: 'read',
  async run(args): Promise<ToolResult> {
    const question = questionArg(args);
    const rawTopic = args.topic;
    const topic =
      typeof rawTopic === 'string' && (RESEARCH_TOPICS as readonly string[]).includes(rawTopic) ? (rawTopic as ResearchTopic) : null;
    if (!question && !topic) {
      return { ok: false, error: `Pass the user's question, or a topic: one of ${RESEARCH_TOPICS.join(', ')}.` };
    }
    // Firebase knowledge base first (vector search, includes newer studies and articles); the
    // on-phone library when it is off, offline or finds nothing.
    if (question) {
      const hits = await searchKnowledge(topic ? `${question} (${topic.replace(/_/g, ' ')})` : question, ['study', 'article'], MAX_RESEARCH_RESULTS);
      if (hits && hits.length > 0) return fromHits(hits);
    }
    const found = findResearch(question, topic);
    if (found.length === 0) return { ok: false, error: `${NO_STUDY} Say so honestly; do not answer from memory.` };
    const results = found.map(researchData);
    return {
      ok: true,
      data: { results },
      cards: [
        {
          type: 'research',
          // One row per paper (two entries can share their main paper; the first one's finding is shown).
          refs: found
            .filter((e, i) => found.findIndex((o) => o.sources[0].id === e.sources[0].id) === i)
            .map((e) => ({ id: e.sources[0].id, short: e.sources[0].short, finding: e.finding, url: doiLink(e.sources[0].doi) })),
        },
      ],
    };
  },
};
