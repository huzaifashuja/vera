import { getActionsForDay, restoreActions, setActionDone, type ActionRow } from '../../db/actions';
import { getPlanForDay } from '../../db/plans';
import { recomputeStreak } from '../../db/streak';
import { t } from '../../i18n';
import { dayKey } from '../../streak/dayKey';
import { rescheduleNotifications } from '../../streak/notifications';
import { ensureTodayActions } from '../../sync';
import { pushActions } from '../../sync/actions';
import type { ToolCard, ToolContext, ToolDef, ToolResult } from '../types';
import { fail, idArg, intArg, textArg, type Checked } from './args';

/** Bounds for a swapped action (docs/AGENT.md): small, doable steps. */
export const SWAP_MIN_MINUTES = 2;
export const SWAP_MAX_MINUTES = 30;
export const TITLE_MAX = 60;
const NOTE_MAX = 240;

const isDone = (a: ActionRow) => a.done_at != null;

export function planCard(day: string, rows: ActionRow[]): ToolCard {
  return {
    type: 'plan',
    day,
    actions: rows.map((a) => ({ id: a.id, title: a.title, minutes: a.minutes, done: isDone(a), behavior: String(a.behavior) })),
  };
}

/** Today's actions, written first from the cached or starter plan if the day has none (as Today does). */
async function todayRows(ctx: ToolContext): Promise<{ day: string; rows: ActionRow[] }> {
  const day = dayKey(ctx.now);
  if (ctx.settings.goals.length > 0) {
    try {
      await ensureTodayActions(ctx.now);
    } catch {
      // The rows already on the phone are still read below.
    }
  }
  return { day, rows: await getActionsForDay(day) };
}

/** "a1 (Walk 10 minutes), a2 (Read before bed)", for errors the model can fix itself. */
const idList = (rows: ActionRow[]) =>
  rows.length ? rows.map((a) => `${a.id} (${a.title})`).join(', ') : 'none, today has no actions yet';

async function findToday(args: Record<string, unknown>, ctx: ToolContext): Promise<Checked<{ day: string; row: ActionRow; rows: ActionRow[] }>> {
  const id = idArg(args, 'action_id');
  if (!id.ok) return id;
  const { day, rows } = await todayRows(ctx);
  const row = rows.find((a) => a.id === id.value);
  if (!row) return fail(`Unknown action_id "${id.value}". Today's ids: ${idList(rows)}.`);
  return { ok: true, value: { day, row, rows } };
}

export const getToday: ToolDef = {
  name: 'get_today',
  description:
    "Today's plan: each action with its id, title, minutes, goal (behavior) and whether it is done, the plan's note, and the streak. Call it before swap_action or mark_action_done to get the action ids, and whenever the user asks what is on today or how today is going.",
  parameters: { type: 'object', properties: {} },
  kind: 'read',
  async run(_args, ctx): Promise<ToolResult> {
    const { day, rows } = await todayRows(ctx);
    const [plan, streak] = await Promise.all([getPlanForDay(day).catch(() => null), recomputeStreak(ctx.now)]);
    const source = rows[0]?.source;
    const note = (plan?.plan.note || (source === 'starter' ? t.starter.note : '')).slice(0, NOTE_MAX);
    const s = streak.state;
    return {
      ok: true,
      data: {
        day,
        actions: rows.map((a) => ({ id: a.id, title: a.title, minutes: a.minutes, behavior: String(a.behavior), done: isDone(a) })),
        planned: rows.length,
        done: rows.filter(isDone).length,
        note,
        streak: { current: s.current, longest: s.longest, freezes: s.freezes, todayDone: s.todayDone },
      },
      cards: [planCard(day, rows)],
    };
  },
};

// ---------- swap_action ----------

type SwapPlan = { day: string; row: ActionRow; title: string; minutes: number };

async function checkSwap(args: Record<string, unknown>, ctx: ToolContext): Promise<Checked<SwapPlan>> {
  const found = await findToday(args, ctx);
  if (!found.ok) return found;
  const { day, row } = found.value;
  if (isDone(row)) return fail(`"${row.title}" is already done today, so it cannot be swapped.`);
  const title = textArg(args, 'new_title', 3, TITLE_MAX);
  if (!title.ok) return title;
  const minutes = intArg(args, 'minutes', SWAP_MIN_MINUTES, SWAP_MAX_MINUTES);
  if (!minutes.ok) return minutes;
  if (title.value.toLowerCase() === row.title.toLowerCase() && minutes.value === row.minutes) {
    return fail('The new action is the same as the current one.');
  }
  return { ok: true, value: { day, row, title: title.value, minutes: minutes.value } };
}

export const swapAction: ToolDef = {
  name: 'swap_action',
  description:
    "Replace one of today's unfinished actions with a smaller or different one the user chose, for the same goal. Use when the user says an action is too much today, does not fit, or asks for an easier one. Needs the action_id from get_today; new_title is short (at most 60 characters) and minutes is 2 to 30. The user confirms before anything changes.",
  parameters: {
    type: 'object',
    properties: {
      action_id: { type: 'string', description: "The id of today's action to replace, from get_today." },
      new_title: { type: 'string', description: 'The new action, short and concrete, for example "Stretch for 5 minutes". At most 60 characters.' },
      minutes: { type: 'integer', description: 'How long the new action takes, 2 to 30 minutes.' },
    },
    required: ['action_id', 'new_title', 'minutes'],
  },
  kind: 'write',
  async describe(args, ctx) {
    const c = await checkSwap(args, ctx);
    if (!c.ok) return c;
    return { ok: true, summary: `Swap '${c.value.row.title}' for '${c.value.title}' (${c.value.minutes} min)` };
  },
  async run(args, ctx): Promise<ToolResult> {
    const c = await checkSwap(args, ctx);
    if (!c.ok) return { ok: false, error: c.error };
    const { day, row, title, minutes } = c.value;
    // Same id, goal, day and source, so the plan sync treats the day as it did before (a day whose
    // rows are all 'plan' is left alone). The old reasons and the measurable target belonged to the
    // old action, so they go; user_set marks it as the user's choice and keeps automatic ticks off.
    await restoreActions([
      {
        ...row,
        title,
        minutes,
        why: '',
        technique: '',
        metric: null,
        target: null,
        measured: null,
        auto_done: 0,
        settled: 0,
        user_set: 1,
      },
    ]);
    void pushActions([day]).catch(() => false);
    void rescheduleNotifications().catch(() => {});
    ctx.onDataChanged();
    const rows = await getActionsForDay(day);
    return { ok: true, data: { swapped: row.id, from: row.title, to: title, minutes }, cards: [planCard(day, rows)] };
  },
};

// ---------- mark_action_done ----------

async function checkDone(args: Record<string, unknown>, ctx: ToolContext): Promise<Checked<{ day: string; row: ActionRow }>> {
  const found = await findToday(args, ctx);
  if (!found.ok) return found;
  if (isDone(found.value.row)) return fail(`"${found.value.row.title}" is already marked done today.`);
  return { ok: true, value: { day: found.value.day, row: found.value.row } };
}

export const markActionDone: ToolDef = {
  name: 'mark_action_done',
  description:
    "Tick one of today's actions as done when the user says they did it. Needs the action_id from get_today. The user confirms first. Counts toward the streak.",
  parameters: {
    type: 'object',
    properties: { action_id: { type: 'string', description: "The id of today's action, from get_today." } },
    required: ['action_id'],
  },
  kind: 'write',
  async describe(args, ctx) {
    const c = await checkDone(args, ctx);
    if (!c.ok) return c;
    return { ok: true, summary: `Mark '${c.value.row.title}' as done` };
  },
  async run(args, ctx): Promise<ToolResult> {
    const c = await checkDone(args, ctx);
    if (!c.ok) return { ok: false, error: c.error };
    const { day, row } = c.value;
    // The same steps as ticking it on Today.
    await setActionDone(row.id, true, ctx.now.getTime());
    void pushActions([day]).catch(() => false);
    const streak = await recomputeStreak(ctx.now);
    void rescheduleNotifications().catch(() => {});
    ctx.onDataChanged();
    const rows = await getActionsForDay(day);
    const s = streak.state;
    return {
      ok: true,
      data: {
        done: row.id,
        title: row.title,
        doneToday: rows.filter(isDone).length,
        planned: rows.length,
        streak: s.current,
        milestone: s.milestoneToday,
      },
      cards: [planCard(day, rows), { type: 'streak', current: s.current, longest: s.longest, freezes: s.freezes }],
    };
  },
};
