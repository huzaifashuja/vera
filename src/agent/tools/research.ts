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

/** Entries for a question and/or topic, best first (empty when nothing in the library fits). */
export function findResearch(question: string | null, topic: ResearchTopic | null): ResearchEntry[] {
  return rank(RESEARCH, question, topic, MAX_RESEARCH_RESULTS);
}

export const getResearch: ToolDef = {
  name: 'get_research',
  description:
    "Vera's library of verified studies (each checked on doi.org). Call it for any science question: is brainrot real, does scrolling hurt attention or sleep, why the 10 minute brainrot limit, blue light, screen time, digital detox, streaks, how long habits take, steps, sleep, breaks. Pass the user's question in their words, and a topic if one clearly fits. Returns up to 3 entries with the finding, its strength, one caveat, the citation and a doi.org link, plus the Vera feature it explains. Answer only with what it returns, in its words; say the strength and the caveat. If it returns ok false, say Vera has no verified study on that, and do not guess.",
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
