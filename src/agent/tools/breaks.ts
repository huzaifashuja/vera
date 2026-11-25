import { BREAKS, type BreakId } from '../../breaks/catalog';
import { loadBreakContext } from '../../breaks/context';
import { levelFor, suggestBreaks } from '../../breaks/engine';
import { t } from '../../i18n';
import type { ToolDef, ToolResult } from '../types';
import { enumArg } from './args';

/** What the user says they need; each maps to the break whose research covers it (catalog.ts). */
export const BREAK_NEEDS = ['urge_to_scroll', 'stress', 'tired_body', 'tired_eyes', 'wind_down'] as const;
export type BreakNeed = (typeof BREAK_NEEDS)[number];

const FOR_NEED: Record<BreakNeed, { id: BreakId; reason: string }> = {
  urge_to_scroll: { id: 'oasis_blocks', reason: 'For the pull to keep scrolling' },
  stress: { id: 'breathe', reason: 'For a calmer moment' },
  tired_body: { id: 'stretch', reason: 'For a body tired of sitting still' },
  tired_eyes: { id: 'find_suki', reason: 'To rest your eyes and attention' },
  wind_down: { id: 'breathe', reason: 'To wind down' },
};

export const suggestBreak: ToolDef = {
  name: 'suggest_break',
  description:
    "Pick one short break game for right now (Oasis Blocks, Breathe with Lumi, Stretch break, Find Lumi) from the user's own data: the open scrolling session, today's videos, the time of day, their goals and which breaks they finish. Returns the break, its length, its adaptive level and why. Give `reason` only when the user said what they need: urge_to_scroll, stress, tired_body, tired_eyes or wind_down. The card lets the user start it.",
  parameters: {
    type: 'object',
    properties: {
      reason: { type: 'string', description: 'Optional. What the user said they need.', enum: [...BREAK_NEEDS] },
    },
  },
  kind: 'read',
  async run(args, ctx): Promise<ToolResult> {
    let need: BreakNeed | null = null;
    if (args.reason != null && args.reason !== '') {
      const r = enumArg(args, 'reason', BREAK_NEEDS);
      if (!r.ok) return { ok: false, error: r.error };
      need = r.value;
    }
    const bctx = await loadBreakContext(ctx.settings, ctx.now);
    const ranked = suggestBreaks(bctx);
    const top = need ? (ranked.find((s) => s.id === FOR_NEED[need!].id) ?? ranked[0]) : ranked[0];
    const id = top.id;
    // The engine's reason lines carry only measured numbers (src/i18n/breaks.ts).
    const first = top.reasons[0];
    const reason = need ? FOR_NEED[need].reason : first ? t.breaks.reasons[first.key](first.value) : t.breaks.hub.noReason;
    const title = t.breaks.names[id].title;
    const minutes = BREAKS[id].minutes;
    const level = levelFor(id, bctx.history, bctx.hour);
    return {
      ok: true,
      data: {
        id,
        title,
        minutes,
        level,
        reason,
        reasons: top.reasons.map((r) => ({ key: r.key, ...(r.value != null ? { value: r.value } : {}) })),
        others: ranked.filter((s) => s.id !== id).map((s) => s.id),
      },
      cards: [{ type: 'break', id, title, minutes, reason }],
    };
  },
};
