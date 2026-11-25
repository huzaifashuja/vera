import AccessibilityReader, { type NudgeType } from '../../../modules/accessibility-reader';
import { kvGet, kvSet, type Settings } from '../../db/settings';
import type { ToolDef, ToolResult } from '../types';
import { durationText, fail, hhmm, numEnumArg, type Checked } from './args';

/**
 * Pausing the scrolling check-ins for a while ("snooze_checkins").
 *
 * The native WellbeingWatch has no snooze of its own, only the master switch and a per-type
 * off list (`nudgesOff`), both pushed with setConfig. A snooze uses the off list: every check-in
 * type except distress goes on it until the snooze ends, so a distress check-in still reaches the
 * user. The end time is kept on the phone (kv `lumi_checkins_snooze_until`) and the user's own
 * settings are never changed, so nothing of it is synced to the account.
 *
 * Ending it needs no timer: AppState's pushNudgeConfig sends `effectiveNudgesOff(settings)`,
 * which adds the snoozed types while the snooze runs and clears the key once it is over. That
 * push runs on launch and on every return to the foreground (the sync cycle), so check-ins are
 * back the first time Vera is opened after the snooze ends. If the user stays in another app the
 * whole time, they come back when Vera is next opened.
 */
export const SNOOZE_KEY = 'lumi_checkins_snooze_until';
export const SNOOZE_MINUTES = [30, 60, 120] as const;

/** Every check-in type, so a new one cannot be left out (the Record must list them all). */
const ALL_TYPES: Record<NudgeType, true> = {
  brainrot: true,
  low_mood: true,
  distress: true,
  rage_bait: true,
  doom_news: true,
  comparison: true,
  long_session: true,
  late_night: true,
  reel_limit_near: true,
  reel_limit: true,
  reel_limit_over: true,
  screen_time_near: true,
  screen_time: true,
  screen_time_over: true,
  in_bed: true,
  winddown: true,
  lying_day: true,
};

/** Paused during a snooze: everything but distress. */
export const SNOOZED_TYPES = (Object.keys(ALL_TYPES) as NudgeType[]).filter((k) => k !== 'distress');

/** The snooze's end (epoch ms), or null when none is running. */
export async function snoozeUntil(nowMs = Date.now()): Promise<number | null> {
  let raw: string | null = null;
  try {
    raw = await kvGet(SNOOZE_KEY);
  } catch {
    return null;
  }
  const until = raw != null ? Number(raw) : NaN;
  return Number.isFinite(until) && until > nowMs ? until : null;
}

/** Pure: the off list to push to native while a snooze may be running. */
export function nudgesOffWithSnooze(off: readonly NudgeType[], until: number | null, nowMs: number): NudgeType[] {
  if (until == null || until <= nowMs) return [...off];
  return Array.from(new Set([...off, ...SNOOZED_TYPES]));
}

/**
 * For AppState.pushNudgeConfig: the user's off list, plus the snoozed types while a snooze runs.
 * Clears an expired snooze. Never throws.
 */
export async function effectiveNudgesOff(s: Pick<Settings, 'nudgesOff'>, nowMs = Date.now()): Promise<NudgeType[]> {
  const until = await snoozeUntil(nowMs);
  if (until == null) {
    try {
      if ((await kvGet(SNOOZE_KEY)) != null) await kvSet(SNOOZE_KEY, '0');
    } catch {
      // Nothing to clear.
    }
  }
  return nudgesOffWithSnooze(s.nudgesOff, until, nowMs);
}

function checkSnooze(args: Record<string, unknown>, settings: Settings): Checked<number> {
  const m = numEnumArg(args, 'minutes', SNOOZE_MINUTES);
  if (!m.ok) return m;
  if (!settings.nudgesEnabled) return fail('Scrolling check-ins are already switched off in Settings, so there is nothing to pause.');
  return { ok: true, value: m.value };
}

export const snoozeCheckins: ToolDef = {
  name: 'snooze_checkins',
  description:
    "Pause the scrolling check-ins (the brainrot box, limit notes, long-session and late-night notes) for 30, 60 or 120 minutes, when the user asks for a break from them. A check-in for distress still comes. They return when the time is up and Vera is next opened. The user confirms first.",
  parameters: {
    type: 'object',
    properties: { minutes: { type: 'integer', description: 'How long in minutes: exactly 30, 60 or 120.' } },
    required: ['minutes'],
  },
  kind: 'write',
  async describe(args, ctx) {
    const c = checkSnooze(args, ctx.settings);
    if (!c.ok) return c;
    const until = ctx.now.getTime() + c.value * 60_000;
    return { ok: true, summary: `Pause scrolling check-ins for ${durationText(c.value)}, until ${hhmm(minutesOf(until))}` };
  },
  async run(args, ctx): Promise<ToolResult> {
    const c = checkSnooze(args, ctx.settings);
    if (!c.ok) return { ok: false, error: c.error };
    const nowMs = ctx.now.getTime();
    const until = nowMs + c.value * 60_000;
    await kvSet(SNOOZE_KEY, String(until));
    try {
      await AccessibilityReader.setConfig({ nudgesOff: nudgesOffWithSnooze(ctx.settings.nudgesOff, until, nowMs) });
    } catch {
      await kvSet(SNOOZE_KEY, '0');
      return { ok: false, error: 'The check-ins could not be paused on this phone right now.' };
    }
    ctx.onDataChanged();
    return { ok: true, data: { minutes: c.value, until: hhmm(minutesOf(until)), distressStillOn: true } };
  },
};

function minutesOf(ms: number): number {
  const d = new Date(ms);
  return d.getHours() * 60 + d.getMinutes();
}
