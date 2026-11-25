import { BREAKS, type BreakId } from '../../breaks/catalog';
import { doiUrl, REFERENCES, type ReferenceId } from '../../research/references';
import type { ToolDef, ToolResult } from '../types';
import { enumArg } from './args';

/**
 * The finding lines the app already shows (src/i18n/en.ts, Insights; and src/breaks/catalog.ts),
 * so Lumi never words a study differently from the app. Tests check they still match en.ts.
 */
export const APP_FINDINGS: Partial<Record<ReferenceId, string>> = {
  chiossi2023:
    'In a study of 60 adults, 10 minutes of TikTok lowered how often people remembered a planned task from 80% to 49%.',
  nguyen2025: 'A review of 71 studies links heavy short-video use with weaker attention.',
  kheirinejad2022: 'In one study, every 5 min of phone use in bed went with falling asleep about 4 min later.',
};

/** Limits of each study, from docs/RESEARCH.md and catalog.ts, so the model does not overstate them. */
const CAVEATS: Partial<Record<ReferenceId, string>> = {
  nguyen2025: 'Mostly cross-sectional: an association, not proof of cause.',
  kheirinejad2022: 'The direction of cause is not known.',
  skorkaBrown2014: 'The studies used Tetris and measured food, drink, drug and other cravings, not the urge to scroll.',
  skorkaBrown2015: 'The studies used Tetris and measured food, drink, drug and other cravings, not the urge to scroll.',
  berman2008: 'The study used real nature photos and walks; the game is a lighter, illustrated version.',
};

const breakRefs = (id: BreakId) => BREAKS[id].evidence.refs.map((r) => ({ id: r.id, finding: BREAKS[id].evidence.finding }));
const appRef = (id: ReferenceId) => ({ id, finding: APP_FINDINGS[id]! });

export const RESEARCH_TOPICS = [
  'short_video_attention',
  'sleep_phone',
  'breaks',
  'cravings',
  'breathing',
  'micro_breaks',
  'nature_attention',
] as const;
export type ResearchTopic = (typeof RESEARCH_TOPICS)[number];

const TOPICS: Record<ResearchTopic, { id: ReferenceId; finding: string }[]> = {
  short_video_attention: [appRef('chiossi2023'), appRef('nguyen2025')],
  sleep_phone: [appRef('kheirinejad2022')],
  breaks: [...breakRefs('oasis_blocks'), ...breakRefs('breathe'), ...breakRefs('stretch'), ...breakRefs('find_suki')],
  cravings: breakRefs('oasis_blocks'),
  breathing: breakRefs('breathe'),
  micro_breaks: breakRefs('stretch'),
  nature_attention: breakRefs('find_suki'),
};

export const getResearch: ToolDef = {
  name: 'get_research',
  description:
    "The verified studies Vera cites on a topic, with the exact finding line the app uses, its limits and the DOI link. Only cite studies this returns, and keep to the finding as written. Topics: short_video_attention (short videos and attention or memory, behind the brainrot limit), sleep_phone (phone use in bed and sleep), breaks (all break games), cravings (Oasis Blocks), breathing (Breathe), micro_breaks (Stretch), nature_attention (Find Lumi). There are no studies here on other topics (for example habit forming or diet): then say Vera has no study to point to.",
  parameters: {
    type: 'object',
    properties: { topic: { type: 'string', description: 'The topic.', enum: [...RESEARCH_TOPICS] } },
    required: ['topic'],
  },
  kind: 'read',
  async run(args): Promise<ToolResult> {
    const topic = enumArg(args, 'topic', RESEARCH_TOPICS);
    if (!topic.ok) return { ok: false, error: `No verified studies on that topic. ${topic.error}` };
    const refs = TOPICS[topic.value].map(({ id, finding }) => {
      const ref = REFERENCES[id];
      return { id, short: ref.cite, finding, url: doiUrl(ref), ...(CAVEATS[id] ? { caveat: CAVEATS[id] } : {}) };
    });
    return {
      ok: true,
      data: { topic: topic.value, refs },
      cards: [{ type: 'research', refs: refs.map(({ id, short, finding, url }) => ({ id, short, finding, url })) }],
    };
  },
};
