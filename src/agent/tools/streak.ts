import { recomputeStreak } from '../../db/streak';
import { nextMilestone } from '../../streak/streakEngine';
import type { ToolDef, ToolResult } from '../types';

export const getStreak: ToolDef = {
  name: 'get_streak',
  description:
    'The streak: current and longest run of days with at least one action done, freezes saved up (a freeze covers a missed day), whether today already counts, the next milestone, and, when paused, the streak that can still be repaired and until which day. Use for any question about the streak or freezes.',
  parameters: { type: 'object', properties: {} },
  kind: 'read',
  async run(_args, ctx): Promise<ToolResult> {
    const { state: s } = await recomputeStreak(ctx.now);
    return {
      ok: true,
      data: {
        current: s.current,
        longest: s.longest,
        freezes: s.freezes,
        status: s.status,
        todayDone: s.todayDone,
        nextMilestone: nextMilestone(s.current),
        ...(s.status === 'paused' ? { pausedStreak: s.pausedStreak, repairUntil: s.repairUntilDay } : {}),
      },
      cards: [{ type: 'streak', current: s.current, longest: s.longest, freezes: s.freezes }],
    };
  },
};
