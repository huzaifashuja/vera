// Plan validation and baseline sanitising. Pure functions, no I/O.

import { readLimits, type Limits, type Usage } from "./limits";
import { clampTarget, isMetric, METRIC_BEHAVIOR, type Metric } from "./progression";

export const BEHAVIORS = ["movement", "nutrition", "sleep", "smoking", "screen_time"] as const;
export const METHODS = [
  "implementation_intention",
  "habit_stacking",
  "environment_restructuring",
  "graded_task",
  "self_monitoring",
  "reward",
  "social_support",
] as const;

export type Behavior = (typeof BEHAVIORS)[number];
export type Method = (typeof METHODS)[number];
export type Language = "en" | "ar";

/** What the app stores and shows. `technique` is the sentence shown under "How to start". */
export interface Action {
  id: string;
  title: string;
  behavior: Behavior;
  why: string;
  minutes: number;
  technique: string;
  method: Method;
  /** A measurable target the app checks from the day's data. */
  target?: { metric: Metric; value: number };
}
export interface Plan {
  actions: Action[];
  note: string;
  /** Brainrot minutes per session before the app's check-in box opens (same as limits.brainrot_minutes). */
  brainrotLimitMin?: number;
  /**
   * Every check-in limit for today (limits.ts), including the lying-down ones (in_bed_minutes,
   * winddown_minutes, lying_day_minutes), each clamped to its bounds by readLimits. The app applies
   * the ones the user has not set.
   */
  limits?: Limits;
}

/** The brainrot box limit: research default and the range the planner may choose from. */
export const BRAINROT_LIMIT = { default: 10, min: 5, max: 20 };

/** Validated setup answers, as given to the prompt. */
export type StartingPoint = Record<string, string | number>;

const isOneOf = <T extends string>(list: readonly T[], v: unknown): v is T =>
  typeof v === "string" && (list as readonly string[]).includes(v);

const isText = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0;

// No shaming words (any form of "fail", lazy, should have, guilt), and no "blue light": the
// evidence that screen light harms adult sleep is not established (research/planning-guidelines.md
// G3, G8). Checked on every text the user sees. Exclamation marks and em dashes are not banned
// here because clean() rewrites them first.
const BANNED = /\b(fail(?:s|ed|ing|ures?)?|lazy|should have|guilt(?:y)?)\b|\bblue[\s-]*light\b/i;
const DEFAULT_NOTE = "Small steps count. Pick one and start whenever you are ready.";
const clean = (s: string) => s.replace(/\s*—\s*/g, ", ").replace(/!/g, ".").trim();

/** A target that fits its action, snapped into range; anything else is dropped. */
function validTarget(raw: unknown, behavior: Behavior): Action["target"] | undefined {
  const t = raw as { metric?: unknown; value?: unknown } | null;
  if (!t || !isMetric(t.metric) || typeof t.value !== "number" || !Number.isFinite(t.value)) return undefined;
  if (METRIC_BEHAVIOR[t.metric] !== behavior) return undefined;
  return { metric: t.metric, value: clampTarget(t.metric, t.value) };
}

/**
 * Keeps the usable actions of a plan and drops the rest. An unsuitable action (banned
 * wording, empty field, out-of-range minutes) costs itself, not the whole plan, as long as
 * 3 to 5 usable ones remain. Repeated titles are collapsed to the first occurrence.
 */
export function validatePlan(
  raw: unknown,
  day: string,
  fallbackLimit = BRAINROT_LIMIT.default,
  usage: Usage | null = null,
): Plan | null {
  const r = raw as { actions?: unknown[]; note?: unknown; brainrot_limit_minutes?: unknown } | null;
  if (!r || !Array.isArray(r.actions) || !isText(r.note)) return null;
  const actions: Action[] = [];
  const seen = new Set<string>();
  for (const a of r.actions as (Record<string, unknown> | null)[]) {
    if (actions.length >= 5) break;
    if (
      !a || !isText(a.title) || !isText(a.why) || !isText(a.how) ||
      !isOneOf(BEHAVIORS, a.behavior) || !isOneOf(METHODS, a.method) ||
      typeof a.minutes !== "number" || !Number.isFinite(a.minutes)
    ) continue;
    const title = clean(a.title).slice(0, 60);
    const why = clean(a.why);
    const technique = clean(a.how);
    if (BANNED.test(title) || BANNED.test(why) || BANNED.test(technique) || seen.has(title)) continue;
    seen.add(title);
    const target = validTarget(a.target, a.behavior);
    actions.push({
      id: `${day}:${a.behavior}:${actions.length}`,
      title,
      behavior: a.behavior,
      why,
      minutes: Math.min(30, Math.max(2, Math.round(a.minutes))),
      technique,
      method: a.method,
      ...(target ? { target } : {}),
    });
  }
  if (actions.length < 3 || actions.length > 5) return null;
  const clamp = (v: number) => Math.min(BRAINROT_LIMIT.max, Math.max(BRAINROT_LIMIT.min, v));
  const limit = typeof r.brainrot_limit_minutes === "number" && Number.isFinite(r.brainrot_limit_minutes)
    ? clamp(Math.round(r.brainrot_limit_minutes))
    : clamp(fallbackLimit);
  // Every check-in limit within bounds, using the brainrot level worked out above. A limit the user
  // set themselves stays theirs (limits.ts), so brainrotLimitMin follows it too.
  const limits = readLimits({ ...(r as Record<string, unknown>), brainrot_limit_minutes: limit }, usage);
  // A note with banned wording is swapped for a neutral one instead of costing the whole plan.
  const note = clean(r.note).slice(0, 160);
  return { actions, note: BANNED.test(note) ? DEFAULT_NOTE : note, brainrotLimitMin: limits.brainrot_minutes, limits };
}

// Must match BaselineAnswers in src/db/settings.ts. "unsure" is left out on purpose: it says nothing.
const BASELINE_CHOICES: Record<string, readonly string[]> = {
  screenTimeHours: ["<1", "1-2", "2-3", "3-4", "4+"],
  dailySteps: ["<3000", "3000-4999", "5000-7499", "7500-9999", "10000+"],
  sleepHours: ["<5", "5-6", "6-7", "7-8", "8+"],
  bedtime: ["before_22", "22_23", "23_00", "00_01", "after_01"],
  sleepQuality: ["very_bad", "fairly_bad", "fairly_good", "very_good"],
  cigarettesPerDay: ["1-5", "6-10", "11-20", "21-30", "31+"],
  fruitVegServings: ["0", "1-2", "3-4", "5+"],
  stage: ["precontemplation", "contemplation", "preparation", "action", "maintenance"],
  motivation: ["identified", "intrinsic", "introjected", "external"],
};
const BASELINE_SCALES = ["scrollControl", "confidence"];

/** Keeps only known fields with known values, so client text can never reach the prompt. */
export function sanitizeBaseline(raw: unknown, today: string): StartingPoint | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const out: StartingPoint = {};
  for (const [field, choices] of Object.entries(BASELINE_CHOICES)) {
    const value = r[field];
    if (isOneOf(choices, value)) out[field] = value;
  }
  for (const field of BASELINE_SCALES) {
    const value = r[field];
    if (typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 5) out[field] = value;
  }
  if (Object.keys(out).length === 0) return null;
  if (typeof r.capturedAt === "string" && /^\d{4}-\d{2}-\d{2}$/.test(r.capturedAt)) {
    const age = Math.round((Date.parse(today) - Date.parse(r.capturedAt)) / 86_400_000);
    if (Number.isFinite(age)) out.baseline_age_days = Math.max(0, age);
  }
  return out;
}
