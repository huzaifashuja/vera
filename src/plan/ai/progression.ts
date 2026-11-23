// How the last plan went, and what that means for today's. Pure functions, no I/O.

export const METRICS = ["steps", "short_video_minutes", "screen_time_minutes"] as const;
export type Metric = (typeof METRICS)[number];

/** steps: at least; the screen metrics: at most. */
const DIRECTION: Record<Metric, "min" | "max"> = {
  steps: "min",
  short_video_minutes: "max",
  screen_time_minutes: "max",
};

/** The goal a measurable action must belong to. */
export const METRIC_BEHAVIOR: Record<Metric, string> = {
  steps: "movement",
  short_video_minutes: "screen_time",
  screen_time_minutes: "screen_time",
};

export const TARGET_LIMITS: Record<Metric, [number, number]> = {
  steps: [1_000, 20_000],
  short_video_minutes: [15, 360],
  screen_time_minutes: [60, 720],
};

const STEP: Record<Metric, number> = { steps: 500, short_video_minutes: 5, screen_time_minutes: 5 };

export interface PastAction {
  title: string;
  behavior: string;
  done: boolean;
  auto: boolean;
  target: { metric: Metric; value: number } | null;
  measured: number | null;
}
export interface PreviousDay {
  day: string;
  actions: PastAction[];
}
export interface HistoryDay {
  day: string;
  planned: number;
  done: number;
}
/**
 * start: no earlier plan. step_up: a fully done plan whose recorded targets were met.
 * hold: mostly done, or done with an unmet target, so the difficulty stays. ease: half or
 * more missed, a target missed by a wide margin, or a disengaged user (no finished plan day
 * in the two most recent history days).
 */
export type Progression = "start" | "step_up" | "hold" | "ease";

export interface PlanLoop {
  previousDay: PreviousDay | null;
  history: HistoryDay[];
  progression: Progression;
  suggestedTargets: Partial<Record<Metric, number>>;
}

export const isMetric = (v: unknown): v is Metric => typeof v === "string" && (METRICS as readonly string[]).includes(v);

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null);

/** Snaps a target to a round number inside its limits. */
export function clampTarget(metric: Metric, value: number): number {
  const [lo, hi] = TARGET_LIMITS[metric];
  const step = STEP[metric];
  return Math.min(hi, Math.max(lo, Math.round(value / step) * step));
}

/** One-line plain text: no control characters, at most 60 characters. */
function cleanTitle(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const t = v.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
  return t.length > 0 ? t : null;
}

/** Keeps only known fields with sane values; anything odd is dropped rather than trusted. */
export function sanitizeHistory(
  rawPrevious: unknown,
  rawHistory: unknown,
  today: string,
  behaviors: readonly string[],
): { previousDay: PreviousDay | null; history: HistoryDay[] } {
  const history: HistoryDay[] = [];
  if (Array.isArray(rawHistory)) {
    for (const h of rawHistory.slice(0, 7)) {
      const r = h as Record<string, unknown> | null;
      if (!r || typeof r.day !== "string" || !DAY_RE.test(r.day) || r.day >= today) continue;
      const planned = num(r.planned);
      const done = num(r.done);
      if (planned == null || done == null || planned > 10) continue;
      history.push({ day: r.day, planned: Math.round(planned), done: Math.min(Math.round(done), Math.round(planned)) });
    }
  }

  const p = rawPrevious as Record<string, unknown> | null;
  if (!p || typeof p !== "object" || typeof p.day !== "string" || !DAY_RE.test(p.day) || p.day >= today) {
    return { previousDay: null, history };
  }
  const actions: PastAction[] = [];
  for (const a of Array.isArray(p.actions) ? p.actions.slice(0, 5) : []) {
    const r = a as Record<string, unknown> | null;
    const title = cleanTitle(r?.title);
    if (!r || !title || typeof r.behavior !== "string" || !behaviors.includes(r.behavior)) continue;
    const t = r.target as Record<string, unknown> | null;
    const value = num(t?.value);
    const target = t && isMetric(t.metric) && value != null ? { metric: t.metric, value } : null;
    actions.push({
      title,
      behavior: r.behavior,
      done: r.done === true,
      auto: r.auto === true,
      target,
      measured: target ? num(r.measured) : null,
    });
  }
  return { previousDay: actions.length > 0 ? { day: p.day, actions } : null, history };
}

/** Whether a target's measured number met it. Without a reading, a done action counts. */
export function targetMet(a: PastAction): boolean {
  if (!a.target) return true;
  if (a.measured == null) return a.done;
  const min = DIRECTION[a.target.metric] === "min";
  return min ? a.measured >= a.target.value : a.measured <= a.target.value;
}

/** A target whose recorded number missed by a wide margin (more than 50 % off). */
export function badlyMissed(a: PastAction): boolean {
  if (!a.target || a.measured == null) return false;
  const min = DIRECTION[a.target.metric] === "min";
  return min ? a.measured < a.target.value * 0.5 : a.measured > a.target.value * 1.5;
}

/**
 * The adaptive difficulty ladder. Completion alone is not progress: a plan rises one small
 * stretch only when everything was finished and the recorded targets were met; when the
 * user struggles or the data worsens, today gets smaller.
 */
export function progression(previous: PreviousDay | null, history: HistoryDay[] = []): Progression {
  if (!previous || previous.actions.length === 0) return "start";
  // Disengaged: no plan day finished in the two most recent history days.
  if (history.length >= 2 && history.slice(0, 2).every((h) => h.done === 0)) return "ease";
  // A target missed by a wide margin eases the plan even when every box was ticked:
  // completion never overrides the measured number.
  if (previous.actions.some(badlyMissed)) return "ease";
  const missed = previous.actions.filter((a) => !a.done).length;
  if (missed === 0) {
    return previous.actions.every(targetMet) ? "step_up" : "hold";
  }
  // Half or more missed.
  if (missed * 2 >= previous.actions.length) return "ease";
  return "hold";
}

/**
 * Suggested targets for today, from yesterday's: about 10 % harder when met, 10 % easier
 * when not, and 25 % easier when missed by a wide margin. Worked out here rather than by
 * the model, so the numbers are steady and always in range.
 */
export function nextTargets(previous: PreviousDay | null): Partial<Record<Metric, number>> {
  const out: Partial<Record<Metric, number>> = {};
  for (const a of previous?.actions ?? []) {
    if (!a.target) continue;
    const { metric, value } = a.target;
    const min = DIRECTION[metric] === "min";
    const met = targetMet(a);
    const scale = min
      ? met ? 1.1 : badlyMissed(a) ? 0.75 : 0.9
      : met ? 0.9 : badlyMissed(a) ? 1.25 : 1.1;
    out[metric] = clampTarget(metric, value * scale);
  }
  return out;
}
