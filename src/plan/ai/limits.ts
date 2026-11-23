// The limits behind Sukoon's check-ins. The plan sets them every day from the user's own numbers;
// the user can change any of them in the app, and a limit the user changed is theirs: the planner
// returns it unchanged. Pure functions, no I/O.

export const LIMITS = {
  /** Videos per day across Instagram, YouTube and TikTok. */
  daily_videos: { min: 20, max: 300, fallback: 50 },
  /** Minutes per day in the three apps. */
  daily_screen_minutes: { min: 30, max: 480, fallback: 90 },
  /** Brainrot (or AI-made) minutes in one session before the check-in box opens. Research default 10. */
  brainrot_minutes: { min: 5, max: 20, fallback: 10 },
  /** Minutes in one scrolling session before the long-session check-in. */
  long_session_minutes: { min: 10, max: 60, fallback: 15 },
  /** Minutes of scrolling after 23:00 before the late-night check-in. */
  late_night_minutes: { min: 5, max: 30, fallback: 5 },
  /**
   * Minutes of short videos while lying in bed (phone sensors, evening) before the in-bed check-in.
   * Default 10: Kheirinejad and others 2022 (doi 10.1007/s00779-022-01694-w) found every 10 minutes of
   * phone use in bed went with about 9 more minutes awake that night.
   */
  in_bed_minutes: { min: 5, max: 20, fallback: 10 },
  /**
   * Minutes of any short videos lying down in the hour before the user's usual bedtime, when that
   * hour starts before 21:00, before the wind-down box. A product rule, no study behind the number.
   */
  winddown_minutes: { min: 5, max: 30, fallback: 15 },
  /** Minutes of any short videos lying down at other times of day before the sit-up note. A product rule. */
  lying_day_minutes: { min: 15, max: 60, fallback: 30 },
} as const;

export type LimitKey = keyof typeof LIMITS;
export type Limits = Record<LimitKey, number>;
export const LIMIT_KEYS = Object.keys(LIMITS) as LimitKey[];

/** Recent use and today's limits, sent by the app with the plan request (numbers only, not stored). */
export interface Usage {
  days: number;
  avg_videos_per_day: number | null;
  avg_screen_minutes_per_day: number | null;
  /** Average minutes of short videos in bed per evening (phone sensors), on days with data. */
  avg_in_bed_minutes_per_day: number | null;
  current_limits: Partial<Limits>;
  set_by_user: LimitKey[];
}

export function clampLimit(key: LimitKey, value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  const { min, max } = LIMITS[key];
  return Math.min(max, Math.max(min, Math.round(value)));
}

const num = (v: unknown, max: number): number | null =>
  typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.min(max, Math.round(v)) : null;

/** Keeps only known numeric fields, so nothing else from the client reaches the prompt. */
export function sanitizeUsage(raw: unknown): Usage | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const current: Partial<Limits> = {};
  const cl = (r.current_limits ?? {}) as Record<string, unknown>;
  for (const key of LIMIT_KEYS) {
    const v = clampLimit(key, cl[key]);
    if (v != null) current[key] = v;
  }
  const setByUser = Array.isArray(r.set_by_user)
    ? (r.set_by_user.filter((k) => (LIMIT_KEYS as string[]).includes(k as string)) as LimitKey[])
    : [];
  return {
    days: num(r.days, 60) ?? 0,
    avg_videos_per_day: num(r.avg_videos_per_day, 5000),
    avg_screen_minutes_per_day: num(r.avg_screen_minutes_per_day, 1440),
    avg_in_bed_minutes_per_day: num(r.avg_in_bed_minutes_per_day, 1440),
    current_limits: current,
    set_by_user: [...new Set(setByUser)],
  };
}

/** Field names in Gemini's answer for each limit. */
export const ANSWER_FIELD: Record<LimitKey, string> = {
  daily_videos: "daily_video_limit",
  daily_screen_minutes: "daily_screen_minutes_limit",
  brainrot_minutes: "brainrot_limit_minutes",
  long_session_minutes: "long_session_minutes",
  late_night_minutes: "late_night_minutes",
  in_bed_minutes: "in_bed_minutes",
  winddown_minutes: "winddown_minutes",
  lying_day_minutes: "lying_day_minutes",
};

/**
 * Today's limits from Gemini's answer: within bounds, a user's own limit kept as it is, and a
 * missing value falling back to the current limit, then to the research or app default.
 */
export function readLimits(answer: Record<string, unknown>, usage: Usage | null): Limits {
  const out = {} as Limits;
  for (const key of LIMIT_KEYS) {
    const current = usage?.current_limits[key];
    if (usage?.set_by_user.includes(key) && current != null) {
      out[key] = current;
      continue;
    }
    out[key] = clampLimit(key, answer[ANSWER_FIELD[key]]) ?? current ?? LIMITS[key].fallback;
  }
  return out;
}
