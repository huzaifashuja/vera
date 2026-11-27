/**
 * Lumi's tools (docs/AGENT.md, "Tools"): read tools run at once, write tools become a
 * PendingAction the user confirms. Each validates its own arguments, and results carry numbers
 * and short strings only: never captions, on-screen text or video titles.
 */
import type { ToolDef } from '../types';
import { suggestBreak } from './breaks';
import { explainVera } from './explain';
import { forget, getMemory, remember } from './memory';
import { getResearch } from './research';
import { setLimit, setReminder } from './settings';
import { snoozeCheckins } from './snooze';
import { getStreak } from './streak';
import { getToday, markActionDone, swapAction } from './today';
import { getUsage } from './usage';

export { setMemoryStore } from './memory';
export { effectiveNudgesOff, snoozeUntil, SNOOZE_KEY } from './snooze';

const TOOLS: ToolDef[] = [
  // read
  getToday,
  getUsage,
  getStreak,
  suggestBreak,
  getResearch,
  explainVera,
  getMemory,
  // write
  swapAction,
  markActionDone,
  setLimit,
  setReminder,
  snoozeCheckins,
  remember,
  forget,
];

export const TOOL_NAMES = [
  'get_today',
  'get_usage',
  'get_streak',
  'suggest_break',
  'get_research',
  'explain_vera',
  'get_memory',
  'swap_action',
  'mark_action_done',
  'set_limit',
  'set_reminder',
  'snooze_checkins',
  'remember',
  'forget',
] as const;

export function getTools(): ToolDef[] {
  return [...TOOLS];
}

