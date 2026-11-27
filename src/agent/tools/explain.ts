import { APP_GUIDE, APP_TOPICS, MAX_APP_RESULTS, type AppEntry, type AppTopic } from '../knowledge/app';
import { metaStr, searchKnowledge } from '../knowledge/cloud';
import { questionArg, rank } from '../knowledge/match';
import type { ToolDef, ToolResult } from '../types';

export const NOT_IN_GUIDE = "Vera's guide has nothing on that.";

/** The best guide topics for a question and/or topic, best first. */
export function findGuide(question: string | null, topic: AppTopic | null): AppEntry[] {
  return rank(APP_GUIDE, question, topic, MAX_APP_RESULTS);
}

export const explainVera: ToolDef = {
  name: 'explain_vera',
  description:
    "How Vera works, from the app's own code and settings: what it tracks and what stays on the phone, how videos are labelled and sorted (Gemini Nano on the phone, rules), brainrot and AI-made labels, feed signals, check-ins and their defaults, daily limits, the daily plan, streaks and freezes, reminders and quiet hours, breaks, the Quran verse option, accounts and deleting data, and Lumi itself. Pass the user's question in their words. Returns up to 2 answers and where to find each in the app. Answer only from what it returns; if ok is false, do not guess how Vera works.",
  parameters: {
    type: 'object',
    properties: {
      question: { type: 'string', description: "The user's question, in their words." },
      topic: { type: 'string', description: 'Optional topic, if one clearly fits.', enum: [...APP_TOPICS] },
    },
  },
  kind: 'read',
  async run(args): Promise<ToolResult> {
    const question = questionArg(args);
    const raw = args.topic;
    const topic = typeof raw === 'string' && (APP_TOPICS as readonly string[]).includes(raw) ? (raw as AppTopic) : null;
    if (!question && !topic) return { ok: false, error: `Pass the user's question, or a topic: one of ${APP_TOPICS.join(', ')}.` };
    // Firebase knowledge base first; the on-phone guide when it is off, offline or finds nothing.
    if (question) {
      const hits = await searchKnowledge(question, ['app'], MAX_APP_RESULTS);
      if (hits && hits.length > 0) {
        return {
          ok: true,
          data: {
            topics: hits.map((h) => ({ id: metaStr(h, 'entry_id') ?? h.docId, title: h.title, answer: h.text, where: metaStr(h, 'where') ?? '' })),
            from: 'knowledge_base',
          },
        };
      }
    }
    const found = findGuide(question, topic);
    if (found.length === 0) return { ok: false, error: `${NOT_IN_GUIDE} Do not guess how Vera works.` };
    return { ok: true, data: { topics: found.map(({ id, title, answer, where }) => ({ id, title, answer, where })) } };
  },
};
