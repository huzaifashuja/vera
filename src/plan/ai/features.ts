// Feature engineering over the day aggregates the app uploads. Pure functions, no I/O.
// Only numeric aggregates ever reach here: the app never sends captions, text or images.

export const APPS = ["instagram", "youtube", "tiktok"] as const;

export interface AppDay {
  minutes?: number;
  opens?: number;
  lateNightMinutes?: number;
}

export interface Aggregate {
  day: string;
  category_minutes: Record<string, number> | null;
  tone_minutes: Record<string, number> | null;
  nudges: Record<string, number> | null;
  screen_time: Record<string, AppDay> | null;
  steps: number | null;
  sleep_min: number | null;
  sleep_start: string | null;
  sleep_end: string | null;
  active_min: number | null;
  resting_hr: number | null;
  actions_done: number;
  streak: number;
}

const avg = (xs: number[]): number | null =>
  xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null;

const nums = <T>(rows: T[], pick: (r: T) => number | null | undefined) =>
  rows.map(pick).filter((v): v is number => typeof v === "number" && Number.isFinite(v));

/** "HH:MM" to minutes, counting times before noon as after midnight (for bedtimes). */
export function clockMinutes(t: string, nightWrap: boolean): number | null {
  const m = /^(\d{1,2}):(\d{2})/.exec(t);
  if (!m) return null;
  const total = Number(m[1]) * 60 + Number(m[2]);
  return nightWrap && total < 12 * 60 ? total + 24 * 60 : total;
}

const toClock = (mins: number | null): string | null => {
  if (mins === null) return null;
  const w = ((mins % 1440) + 1440) % 1440;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(Math.floor(w / 60))}:${pad(w % 60)}`;
};

function spread(xs: number[]): number | null {
  if (xs.length < 3) return null;
  const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
  return Math.round(Math.sqrt(xs.reduce((s, x) => s + (x - mean) ** 2, 0) / xs.length));
}

/** Recent 3 days against the days before them, as a percent change. Null without enough data. */
export function trend(values: number[]): number | null {
  if (values.length < 5) return null;
  const recent = avg(values.slice(0, 3));
  const before = avg(values.slice(3));
  if (recent === null || before === null || before === 0) return null;
  return Math.round(((recent - before) / before) * 100);
}

/** How a bedtime spread reads as a focus: steady, moderate or irregular. */
export function spreadBand(minutes: number | null): "steady" | "moderate" | "irregular" | null {
  if (minutes == null) return null;
  if (minutes >= 75) return "irregular";
  if (minutes >= 45) return "moderate";
  return "steady";
}

export function computeFeatures(rows: Aggregate[], today: string) {
  // rows are newest first
  const appTotals = (r: Aggregate) =>
    APPS.reduce((s, a) => s + (Number(r.screen_time?.[a]?.minutes) || 0), 0);
  const appOpens = (r: Aggregate) =>
    APPS.reduce((s, a) => s + (Number(r.screen_time?.[a]?.opens) || 0), 0);
  const appLate = (r: Aggregate) =>
    APPS.reduce((s, a) => s + (Number(r.screen_time?.[a]?.lateNightMinutes) || 0), 0);
  const perApp = Object.fromEntries(
    APPS.map((a) => [
      a,
      {
        avg_minutes: avg(nums(rows, (r) => r.screen_time?.[a]?.minutes)),
        avg_opens: avg(nums(rows, (r) => r.screen_time?.[a]?.opens)),
        avg_late_night_minutes: avg(nums(rows, (r) => r.screen_time?.[a]?.lateNightMinutes)),
      },
    ]),
  );
  const withScreen = rows.filter((r) => r.screen_time && Object.keys(r.screen_time).length > 0);
  const avgMinutes = withScreen.length ? avg(withScreen.map(appTotals)) : null;
  const avgOpens = withScreen.length ? avg(withScreen.map(appOpens)) : null;
  // Opens per hour of video-app time: many opens with few minutes is the fragmentation signal.
  const opensPerHour =
    avgMinutes && avgOpens && avgMinutes > 0
      ? Math.round(((avgOpens / avgMinutes) * 60) * 10) / 10
      : null;

  const categoryTotals: Record<string, number> = {};
  for (const r of rows) {
    for (const [k, v] of Object.entries(r.category_minutes ?? {})) {
      categoryTotals[k] = (categoryTotals[k] ?? 0) + (Number(v) || 0);
    }
  }
  const categoryAvg = Object.fromEntries(
    Object.entries(categoryTotals)
      .sort((a, b) => b[1] - a[1])
      .map(([k, v]) => [k, Math.round(v / Math.max(1, rows.length))]),
  );

  const sumMap = (pick: (r: Aggregate) => Record<string, number> | null) => {
    const t: Record<string, number> = {};
    for (const r of rows) for (const [k, v] of Object.entries(pick(r) ?? {})) t[k] = (t[k] ?? 0) + (Number(v) || 0);
    return t;
  };
  const toneTotals = sumMap((r) => r.tone_minutes);
  // rot (brainrot or AI-made) overlaps the real tones, so it is left out of the total.
  const toneAll = Object.entries(toneTotals).filter(([k]) => k !== "rot").reduce((a, [, b]) => a + b, 0);
  const tonePerDay = Object.fromEntries(
    Object.entries(toneTotals)
      .sort((a, b) => b[1] - a[1])
      .map(([k, v]) => [k, Math.round(v / Math.max(1, rows.length))]),
  );
  const nudgeTotals = sumMap((r) => r.nudges);
  // The brainrot level: minutes of brainrot or AI-made videos per day, each video once.
  const brainrotPerDay: number | null =
    toneTotals["rot"] !== undefined || toneTotals["brainrot"] !== undefined
      ? Math.round((toneTotals["rot"] ?? toneTotals["brainrot"] ?? 0) / Math.max(1, rows.length))
      : null;
  const brainrotTrend = trend(
    rows.map((r) =>
      Number(r.tone_minutes?.["rot"] ?? 0) + Number(r.tone_minutes?.["brainrot"] ?? 0),
    ),
  );

  const bedtimes = rows.flatMap((r) => (r.sleep_start ? [clockMinutes(r.sleep_start, true)] : [])).filter(
    (v): v is number => v !== null,
  );
  const wakes = rows.flatMap((r) => (r.sleep_end ? [clockMinutes(r.sleep_end, false)] : [])).filter(
    (v): v is number => v !== null,
  );
  const bedtimeSpread = spread(bedtimes);

  const lastActive = rows.find((r) => r.actions_done > 0);
  const dayMs = 86_400_000;
  const yesterday = rows.find((r) => r.day < today);

  return {
    days_of_data: rows.length,
    streak: rows[0]?.streak ?? 0,
    days_since_last_action: lastActive
      ? Math.max(0, Math.round((Date.parse(today) - Date.parse(lastActive.day)) / dayMs))
      : null,
    active_days_of_last_7: rows.slice(0, 7).filter((r) => r.actions_done > 0).length,
    actions_done_yesterday: yesterday?.actions_done ?? null,
    screen: {
      avg_minutes_three_apps: avgMinutes,
      avg_opens: avgOpens,
      opens_per_hour: opensPerHour,
      late_night_minutes_per_day: withScreen.length ? avg(withScreen.map(appLate)) : null,
      trend_percent_recent_vs_before: trend(withScreen.map(appTotals)),
      per_app: perApp,
    },
    content_minutes_per_day_by_category: categoryAvg,
    feed_tone: {
      minutes_per_day_by_tone: tonePerDay,
      brainrot_minutes_per_day: brainrotPerDay,
      brainrot_trend_percent: brainrotTrend,
      brainrot_box_openings_14d: Math.round(nudgeTotals["brainrot"] ?? 0),
      uplifting_share_percent: toneAll > 0 ? Math.round(((toneTotals["uplifting"] ?? 0) / toneAll) * 100) : null,
      scrolling_nudges_last_14_days: nudgeTotals,
    },
    sleep: {
      avg_minutes: avg(nums(rows, (r) => r.sleep_min)),
      avg_bedtime: toClock(avg(bedtimes)),
      avg_wake_time: toClock(avg(wakes)),
      bedtime_spread_minutes: bedtimeSpread,
      bedtime_spread_band: spreadBand(bedtimeSpread),
    },
    movement: {
      avg_steps: avg(nums(rows, (r) => r.steps)),
      steps_trend_percent: trend(nums(rows, (r) => r.steps)),
      avg_active_minutes: avg(nums(rows, (r) => r.active_min)),
    },
  };
}

export type Features = ReturnType<typeof computeFeatures>;

/**
 * The brainrot check-in level for today, from the measured data. Research default 10 (the
 * episode length tied to a measurable effect in one experiment), tightened when the user's
 * brainrot minutes or box openings are high or they have a screen-time goal, relaxed when
 * their brainrot minutes are already low. A behavioural intervention, not a safety limit.
 */
export function recommendBrainrotLimit(features: Features, goals: string[]): number {
  const brainrot = features.feed_tone.brainrot_minutes_per_day;
  const trendPct = features.feed_tone.brainrot_trend_percent;
  const opens = features.feed_tone.brainrot_box_openings_14d;
  let limit = 10;
  if (brainrot != null) {
    if (brainrot >= 30) limit = 6;
    else if (brainrot >= 15) limit = 8;
    else if (brainrot <= 10 && opens <= 1) limit = 12;
  }
  if (goals.includes("screen_time") && (brainrot ?? 0) >= 15) limit -= 1;
  if (opens >= 3) limit -= 2;
  else if (opens === 2 && (brainrot ?? 0) >= 15) limit -= 1;
  if ((trendPct ?? 0) > 20) limit -= 1;
  return Math.min(20, Math.max(5, limit));
}
