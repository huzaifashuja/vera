import type { Settings } from '../../db/settings';
import { t } from '../../i18n';
import { LIMIT_BOUNDS, limitValue, userSetsLimit, type LimitKey } from '../../plan/limits';
import { inQuietHours } from '../../streak/notificationPlan';
import type { ToolCard, ToolContext, ToolDef, ToolResult } from '../types';
import { enumArg, fail, hhmm, intArg, timeArg, type Checked } from './args';

// ---------- set_limit ----------

/** The limits Lumi may change, by the names the model uses, and the app's own key for each. */
export const LIMIT_TOOL_KEYS = ['brainrot_session_minutes', 'daily_videos', 'daily_screen_minutes'] as const;
export type LimitToolKey = (typeof LIMIT_TOOL_KEYS)[number];
export const LIMIT_TOOL_MAP: Record<LimitToolKey, LimitKey> = {
  brainrot_session_minutes: 'brainrot_minutes',
  daily_videos: 'daily_videos',
  daily_screen_minutes: 'daily_screen_minutes',
};

const unitOf = (key: LimitKey) => (key === 'daily_videos' ? 'videos' : 'min');
const valueText = (key: LimitKey, v: number) => (v > 0 ? t.limits.value[key](v) : 'off');
const labelOf = (key: LimitKey) => t.limits.label[key];

type LimitChange = { key: LimitKey; from: number; to: number };

function checkLimit(args: Record<string, unknown>, ctx: ToolContext): Checked<LimitChange> {
  const k = enumArg(args, 'key', LIMIT_TOOL_KEYS);
  if (!k.ok) return k;
  const key = LIMIT_TOOL_MAP[k.value];
  const { min, max } = LIMIT_BOUNDS[key];
  const v = intArg(args, 'value', min, max);
  if (!v.ok) return v;
  const from = limitValue(ctx.settings, key);
  if (from === v.value) return fail(`${labelOf(key)} is already ${valueText(key, from)}.`);
  return { ok: true, value: { key, from, to: v.value } };
}

export const setLimit: ToolDef = {
  name: 'set_limit',
  description:
    "Change one of the user's check-in limits when they ask for a stricter or looser one. key: brainrot_session_minutes (brainrot minutes in one session before the check-in box, 5 to 20), daily_videos (videos a day, 20 to 300) or daily_screen_minutes (minutes a day on TikTok, Instagram and YouTube, 30 to 480). Once the user sets a limit, new plans leave it alone. The user confirms first.",
  parameters: {
    type: 'object',
    properties: {
      key: { type: 'string', description: 'Which limit.', enum: [...LIMIT_TOOL_KEYS] },
      value: { type: 'integer', description: 'The new limit, within the bounds for that key.' },
    },
    required: ['key', 'value'],
  },
  kind: 'write',
  async describe(args, ctx) {
    const c = checkLimit(args, ctx);
    if (!c.ok) return c;
    const { key, from, to } = c.value;
    const label = labelOf(key);
    const summary =
      from > 0
        ? `Change ${label.charAt(0).toLowerCase()}${label.slice(1)} from ${valueText(key, from)} to ${valueText(key, to)}`
        : `Set ${label.charAt(0).toLowerCase()}${label.slice(1)} to ${valueText(key, to)}`;
    return { ok: true, summary };
  },
  async run(args, ctx): Promise<ToolResult> {
    const c = checkLimit(args, ctx);
    if (!c.ok) return { ok: false, error: c.error };
    const { key, from, to } = c.value;
    // The same change as the steppers on the Feed screen: the value, and the limit becomes the user's.
    const patch = userSetsLimit(ctx.settings, key, to);
    for (const [k, v] of Object.entries(patch)) await ctx.updateSetting(k as keyof Settings, v as never);
    ctx.onDataChanged();
    const card: ToolCard = { type: 'limit', key, label: labelOf(key), from: from > 0 ? from : null, to, unit: unitOf(key) };
    return { ok: true, data: { key, from: from > 0 ? from : null, to, unit: unitOf(key) }, cards: [card] };
  },
};

// ---------- set_reminder ----------

function checkReminder(args: Record<string, unknown>, ctx: ToolContext): Checked<{ atMin: number; from: number | null }> {
  const at = timeArg(args, 'time');
  if (!at.ok) return at;
  const s = ctx.settings;
  if (inQuietHours(at.value, s.quietStartMin, s.quietEndMin)) {
    return fail(
      `${hhmm(at.value)} is inside the user's quiet hours (${hhmm(s.quietStartMin)} to ${hhmm(s.quietEndMin)}), when Vera sends nothing. Pick a time outside them.`,
    );
  }
  if (s.reminderMinutes === at.value) return fail(`The daily reminder is already at ${hhmm(at.value)}.`);
  return { ok: true, value: { atMin: at.value, from: s.reminderMinutes } };
}

export const setReminder: ToolDef = {
  name: 'set_reminder',
  description:
    "Set the time of the daily reminder to do today's actions, as a 24-hour time \"HH:MM\". Use when the user asks for a reminder at a certain time or says the reminder comes at a bad time. It cannot be inside the user's quiet hours. The user confirms first.",
  parameters: {
    type: 'object',
    properties: { time: { type: 'string', description: '24-hour local time, for example "07:30" or "19:00".' } },
    required: ['time'],
  },
  kind: 'write',
  async describe(args, ctx) {
    const c = checkReminder(args, ctx);
    if (!c.ok) return c;
    const off = !ctx.settings.types.reminder ? ' and turn reminders on' : '';
    return { ok: true, summary: `Set your daily reminder to ${hhmm(c.value.atMin)}${off}` };
  },
  async run(args, ctx): Promise<ToolResult> {
    const c = checkReminder(args, ctx);
    if (!c.ok) return { ok: false, error: c.error };
    const { atMin, from } = c.value;
    await ctx.updateSetting('reminderMinutes', atMin);
    // Asking for a reminder at a time means wanting it: the confirm sentence says it is turned on.
    if (!ctx.settings.types.reminder) await ctx.updateSetting('types', { ...ctx.settings.types, reminder: true });
    ctx.onDataChanged();
    return {
      ok: true,
      // from null: the reminder followed the time the user usually finishes an action.
      data: { time: hhmm(atMin), atMin, from: from != null ? hhmm(from) : null },
      cards: [{ type: 'reminder', atMin }],
    };
  },
};
