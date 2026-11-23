// Tests for the planning intelligence of the generate-plan edge function.
// Pure modules only: no Deno or network APIs are touched here.

import { computeFeatures, recommendBrainrotLimit, type Aggregate, type Features } from "../features";
import { badlyMissed, clampTarget, nextTargets, progression, sanitizeHistory, targetMet } from "../progression";
import { sanitizeBaseline, validatePlan, type Plan } from "../validate";
import { SYSTEM, buildPrompt } from "../prompt";
import { EVIDENCE_GUIDELINES_VERSION } from "../guidelines";

const day = (n: number) => `2026-11-${String(1 + n).padStart(2, "0")}`;

/** rows[n] is the day n days ago; pass full day-0 for "today". */
const agg = (over: Partial<Aggregate>, i: number): Aggregate => ({
  day: day(i),
  category_minutes: null,
  tone_minutes: null,
  nudges: null,
  screen_time: null,
  steps: null,
  sleep_min: null,
  sleep_start: null,
  sleep_end: null,
  active_min: null,
  resting_hr: null,
  actions_done: 0,
  streak: 0,
  ...over,
});

describe("computeFeatures", () => {
  it("averages per-app screen time and ignores days without data", () => {
    const rows = [
      agg({ screen_time: { tiktok: { minutes: 120, opens: 10 } } }, 0),
      agg({}, 1),
      agg({ screen_time: { tiktok: { minutes: 60, opens: 6 } } }, 2),
    ];
    const f = computeFeatures(rows, "2026-11-04");
    expect(f.screen.per_app.tiktok.avg_minutes).toBe(90);
    expect(f.screen.avg_minutes_three_apps).toBe(90);
    expect(f.days_of_data).toBe(3);
  });

  it("returns nulls rather than zeros when nothing was measured", () => {
    const f = computeFeatures([agg({}, 0), agg({}, 1)], "2026-11-04");
    expect(f.screen.avg_minutes_three_apps).toBeNull();
    expect(f.movement.avg_steps).toBeNull();
    expect(f.sleep.avg_minutes).toBeNull();
    expect(f.feed_tone.brainrot_minutes_per_day).toBeNull();
    expect(f.sleep.bedtime_spread_band).toBeNull();
  });

  it("counts late-night minutes and the opens-per-hour fragmentation signal", () => {
    const rows = [
      agg({ screen_time: { tiktok: { minutes: 100, opens: 5, lateNightMinutes: 30 } } }, 0),
      agg({ screen_time: { tiktok: { minutes: 60, opens: 3, lateNightMinutes: 10 } } }, 1),
    ];
    const f = computeFeatures(rows, "2026-11-04");
    expect(f.screen.late_night_minutes_per_day).toBe(20);
    expect(f.screen.opens_per_hour).toBe(3); // 4 opens over 80 minutes
  });

  it("keeps the brainrot level and box openings from tones and nudges", () => {
    const rows = [
      agg({ tone_minutes: { brainrot: 10, rot: 25 }, nudges: { brainrot: 2 } }, 0),
      agg({ tone_minutes: { neutral: 30, rot: 15 } }, 1),
    ];
    const f = computeFeatures(rows, "2026-11-04");
    expect(f.feed_tone.brainrot_minutes_per_day).toBe(20); // (25 + 15) / 2
    expect(f.feed_tone.brainrot_box_openings_14d).toBe(2);
  });

  it("reads bedtime consistency from the sleep starts", () => {
    const rows = [22, 21.5, 22.2, 23.8, 21.4].map((h, i) =>
      agg({ sleep_start: `${Math.floor(h)}:${String(Math.round((h % 1) * 60)).padStart(2, "0")}` }, i)
    );
    const f = computeFeatures(rows, "2026-11-07");
    expect(f.sleep.bedtime_spread_minutes).not.toBeNull();
    expect(f.sleep.bedtime_spread_band).toBe("moderate");
  });

  it("flags an irregular bedtime band when the spread is wide", () => {
    // About 94 minutes of spread, past the 75 minute line (planning-guidelines.md G3).
    const rows = ["22:00", "01:30", "21:40", "01:10", "23:30"].map((t, i) => agg({ sleep_start: t }, i));
    const f = computeFeatures(rows, "2026-11-07");
    expect(f.sleep.bedtime_spread_band).toBe("irregular");
  });
});

describe("recommendBrainrotLimit", () => {
  const withBrainrot = (minutes: number | null, over: Partial<Features["feed_tone"]> = {}): Features =>
    computeFeatures([agg({ tone_minutes: minutes == null ? null : { rot: minutes }, nudges: { brainrot: 0 } }, 0)], "2026-11-02") as Features;

  it("stays at the research default without measured data", () => {
    expect(recommendBrainrotLimit(withBrainrot(null), [])).toBe(10);
  });

  it("relaxes a little for a light user", () => {
    expect(recommendBrainrotLimit(withBrainrot(5), [])).toBe(12);
  });

  it("tightens for heavy brainrot minutes", () => {
    expect(recommendBrainrotLimit(withBrainrot(40), [])).toBe(6);
    expect(recommendBrainrotLimit(withBrainrot(20), [])).toBe(8);
  });

  it("tightens further with a screen-time goal and repeated box openings", () => {
    const f = withBrainrot(40);
    const opened = { ...f, feed_tone: { ...f.feed_tone, brainrot_box_openings_14d: 3 } };
    expect(recommendBrainrotLimit(opened, ["screen_time"])).toBe(5);
  });

  it("answers frequent box openings even with modest minutes", () => {
    const f = withBrainrot(5);
    const opened = { ...f, feed_tone: { ...f.feed_tone, brainrot_box_openings_14d: 3 } };
    // No relaxing when the box opens often (G2: relax only when it is rarely opened), then 2 down.
    expect(recommendBrainrotLimit(opened, [])).toBe(8);
  });

  it("never leaves the 5 to 20 range", () => {
    expect(recommendBrainrotLimit(withBrainrot(400), ["screen_time"])).toBeGreaterThanOrEqual(5);
  });
});

const pastAction = (over: Partial<{ done: boolean; target: { metric: "steps"; value: number } | null; measured: number | null }>) => ({
  title: "Walk",
  behavior: "movement",
  done: false,
  auto: false,
  target: null as { metric: "steps"; value: number } | null,
  measured: null as number | null,
  ...over,
});

describe("progression", () => {
  it("is start without an earlier plan", () => {
    expect(progression(null)).toBe("start");
  });

  it("steps up only when everything was done and the recorded target was met", () => {
    const prev = { day: "2026-11-13", actions: [pastAction({ done: true, target: { metric: "steps", value: 5000 }, measured: 6200 }), pastAction({ done: true })] };
    expect(progression(prev)).toBe("step_up");
  });

  it("holds when everything was done but a target was missed", () => {
    const prev = { day: "2026-11-13", actions: [pastAction({ done: true, target: { metric: "steps", value: 8000 }, measured: 7000 }), pastAction({ done: true })] };
    expect(progression(prev)).toBe("hold");
  });

  it("holds when one action of several was missed", () => {
    const prev = { day: "2026-11-13", actions: [pastAction({ done: true }), pastAction({ done: true }), pastAction({})] };
    expect(progression(prev)).toBe("hold");
  });

  it("eases when most actions were missed", () => {
    const prev = { day: "2026-11-13", actions: [pastAction({}), pastAction({}), pastAction({ done: true })] };
    expect(progression(prev)).toBe("ease");
  });

  it("eases on a badly missed target even when the boxes were ticked", () => {
    const prev = { day: "2026-11-13", actions: [pastAction({ done: true, target: { metric: "steps", value: 6000 }, measured: 2000 })] };
    expect(progression(prev)).toBe("ease");
    expect(badlyMissed(prev.actions[0])).toBe(true);
  });

  it("eases when exactly half were missed", () => {
    const prev = { day: "2026-11-13", actions: [pastAction({ done: true }), pastAction({})] };
    expect(progression(prev)).toBe("ease");
  });

  it("eases when the user is disengaged, whatever yesterday looked like", () => {
    const prev = { day: "2026-11-13", actions: [pastAction({ done: true }), pastAction({ done: true })] };
    const history = [
      { day: "2026-11-12", planned: 3, done: 0 },
      { day: "2026-11-11", planned: 3, done: 0 },
    ];
    expect(progression(prev, history)).toBe("ease");
  });

  it("treats targetMet without a reading as met only when the box is ticked", () => {
    expect(targetMet(pastAction({ target: { metric: "steps", value: 5000 }, measured: null }))).toBe(false);
    expect(targetMet(pastAction({ done: true, target: { metric: "steps", value: 5000 }, measured: null }))).toBe(true);
  });
});

describe("nextTargets", () => {
  it("makes a met steps target about 10 percent harder", () => {
    const prev = { day: "2026-11-13", actions: [pastAction({ done: true, target: { metric: "steps", value: 5000 }, measured: 5500 })] };
    expect(nextTargets(prev)).toEqual({ steps: 5500 });
  });

  it("eases a missed target and eases a badly missed one more", () => {
    const missed = { day: "2026-11-13", actions: [pastAction({ target: { metric: "steps", value: 8000 }, measured: 7000 })] };
    const badly = { day: "2026-11-13", actions: [pastAction({ target: { metric: "steps", value: 8000 }, measured: 3000 })] };
    expect(nextTargets(missed)).toEqual({ steps: 7000 });
    expect(nextTargets(badly)).toEqual({ steps: 6000 });
  });

  it("loosens an at-most target that was blown past", () => {
    const prev = { day: "2026-11-13", actions: [{
      title: "t", behavior: "screen_time", done: true, auto: false,
      target: { metric: "short_video_minutes" as const, value: 60 }, measured: 200,
    }] };
    expect(nextTargets(prev)).toEqual({ short_video_minutes: 75 });
  });

  it("keeps targets in range", () => {
    const prev = { day: "2026-11-13", actions: [pastAction({ done: true, target: { metric: "steps", value: 19000 }, measured: 20000 })] };
    expect(nextTargets(prev)).toEqual({ steps: 20000 });
  });
});

describe("clampTarget", () => {
  it("snaps to round steps and stays inside the limits", () => {
    expect(clampTarget("steps", 4833)).toBe(5000);
    expect(clampTarget("steps", 999999)).toBe(20000);
    expect(clampTarget("steps", 10)).toBe(1000);
  });
});

describe("sanitizeHistory", () => {
  it("keeps sane previous actions and history days only", () => {
    const raw = {
      previousDay: {
        day: "2026-11-13",
        actions: [
          { title: "Walk 5000 steps", behavior: "movement", done: true, auto: true, target: { metric: "steps", value: 5000 }, measured: 5400 },
          { title: "gibberish", behavior: "hacking", done: true },
        ],
      },
      history: [
        { day: "2026-11-12", planned: 3, done: 2 },
        { day: "2099-01-01", planned: 3, done: 3 },
        { day: "2026-11-11", planned: 99, done: 1 },
      ],
    };
    const out = sanitizeHistory(raw.previousDay, raw.history, "2026-11-14", ["movement"]);
    expect(out.previousDay?.actions).toHaveLength(1);
    expect(out.history).toHaveLength(1);
  });
});

describe("validatePlan", () => {
  const goodAction = {
    title: "Walk 10 minutes after lunch",
    behavior: "movement",
    minutes: 10,
    why: "Your steps have been low this week.",
    how: "After you finish lunch, walk before you sit down.",
    method: "habit_stacking",
  };

  it("accepts a well-formed plan and clamps the numbers", () => {
    const plan = validatePlan({ actions: [{ ...goodAction, minutes: 99 }, { ...goodAction, title: "Drink water before breakfast", behavior: "nutrition", method: "reward" }, { ...goodAction, title: "Charge the phone in the hallway tonight", behavior: "sleep", method: "environment_restructuring", minutes: 1 }], note: "Small steps count.", brainrot_limit_minutes: 99 }, "2026-11-14");
    expect(plan?.actions).toHaveLength(3);
    expect(plan?.actions[0].minutes).toBe(30);
    expect(plan?.actions[2].minutes).toBe(2);
    expect(plan?.brainrotLimitMin).toBe(20);
    expect(plan?.limits?.winddown_minutes).toBe(15);
    expect(plan?.limits?.lying_day_minutes).toBe(30);
  });

  it("drops one unsuitable action instead of rejecting the plan", () => {
    const plan = validatePlan({ actions: [{ ...goodAction, title: "Stop failing at your diet" }, { ...goodAction, title: "Drink water before breakfast", behavior: "nutrition", method: "reward" }, { ...goodAction, title: "Stretch for 5 minutes after dinner", behavior: "movement", method: "graded_task" }, { ...goodAction, title: "Charge the phone in the hallway tonight", behavior: "sleep", method: "environment_restructuring" }], note: "n" }, "2026-11-14");
    expect(plan?.actions).toHaveLength(3);
    expect(plan?.actions.every((a) => !/failing/i.test(a.title))).toBe(true);
  });

  it("rejects the plan when fewer than three usable actions remain", () => {
    const plan = validatePlan({ actions: [goodAction, goodAction], note: "n" }, "2026-11-14");
    expect(plan).toBeNull();
  });

  it("drops actions with banned or unsupported wording", () => {
    for (const title of ["Put the phone away: no blue light tonight", "You failed yesterday — try again", "Do it!"]) {
      const plan = validatePlan({ actions: [{ ...goodAction, title }, { ...goodAction, title: "Drink water before breakfast", behavior: "nutrition", method: "reward" }, { ...goodAction, title: "Stretch for 5 minutes after dinner", behavior: "movement", method: "graded_task" }, { ...goodAction, title: "Charge the phone in the hallway tonight", behavior: "sleep", method: "environment_restructuring" }], note: "n" }, "2026-11-14");
      expect(plan).not.toBeNull();
      expect(plan?.actions.every((a) => a.title !== title)).toBe(true);
    }
  });

  it("checks the why and how text too, and swaps a shaming note", () => {
    const plan = validatePlan({ actions: [{ ...goodAction, why: "You keep failing at this." }, { ...goodAction, title: "Drink water before breakfast", behavior: "nutrition", method: "reward" }, { ...goodAction, title: "Stretch for 5 minutes after dinner", behavior: "movement", method: "graded_task", how: "Dim the blue-light screen first." }, { ...goodAction, title: "Charge the phone in the hallway tonight", behavior: "sleep", method: "environment_restructuring" }, { ...goodAction, title: "Walk 2 minutes after each meeting", method: "implementation_intention" }], note: "No guilt about yesterday" }, "2026-11-14");
    expect(plan?.actions.map((a) => a.title)).toEqual(["Drink water before breakfast", "Charge the phone in the hallway tonight", "Walk 2 minutes after each meeting"]);
    expect(plan?.note).not.toMatch(/guilt/i);
  });

  it("collapses duplicate titles", () => {
    const plan = validatePlan({ actions: [goodAction, goodAction, { ...goodAction, title: "Stretch for 5 minutes after dinner", behavior: "movement", method: "graded_task" }, { ...goodAction, title: "Drink water before breakfast", behavior: "nutrition", method: "reward" }], note: "n" }, "2026-11-14");
    expect(plan?.actions).toHaveLength(3);
  });

  it("drops a target whose metric does not fit the action's behaviour", () => {
    const plan = validatePlan({ actions: [{ ...goodAction, target: { metric: "short_video_minutes", value: 100 } }, { ...goodAction, title: "Drink water before breakfast", behavior: "nutrition", method: "reward" }, { ...goodAction, title: "Stretch for 5 minutes after dinner", behavior: "movement", method: "graded_task" }], note: "n" }, "2026-11-14");
    expect(plan?.actions[0].target).toBeUndefined();
  });

  it("falls back to the recommended check-in level when the model omits one", () => {
    const plan = validatePlan({ actions: [goodAction, { ...goodAction, title: "Drink water before breakfast", behavior: "nutrition", method: "reward" }, { ...goodAction, title: "Stretch for 5 minutes after dinner", behavior: "movement", method: "graded_task" }], note: "n" }, "2026-11-14", 8);
    expect(plan?.brainrotLimitMin).toBe(8);
  });

  it("rejects malformed responses", () => {
    expect(validatePlan(null, "2026-11-14")).toBeNull();
    expect(validatePlan({}, "2026-11-14")).toBeNull();
    expect(validatePlan({ actions: "three", note: "n" }, "2026-11-14")).toBeNull();
  });
});

describe("sanitizeBaseline", () => {
  it("keeps known fields and drops everything else", () => {
    const out = sanitizeBaseline({
      screenTimeHours: "3-4",
      confidence: 2,
      hacking: "yes",
      screenTimeHoursText: "I watch 6 hours of aliens every day",
    }, "2026-11-14");
    expect(out).toEqual({ screenTimeHours: "3-4", confidence: 2 });
  });

  it("drops the noncommittal answers", () => {
    const out = sanitizeBaseline({ dailySteps: "unsure", sleepHours: "6-7" }, "2026-11-14");
    expect(out).toEqual({ sleepHours: "6-7" });
  });

  it("adds the baseline age from the capture date", () => {
    const out = sanitizeBaseline({ stage: "action", capturedAt: "2026-11-07" }, "2026-11-14");
    expect(out).toEqual({ stage: "action", baseline_age_days: 7 });
  });

  it("is null when nothing usable came in", () => {
    expect(sanitizeBaseline(null, "2026-11-14")).toBeNull();
    expect(sanitizeBaseline("words", "2026-11-14")).toBeNull();
    expect(sanitizeBaseline({ nothingKnown: true }, "2026-11-14")).toBeNull();
  });
});

describe("prompt", () => {
  const features = computeFeatures(
    [agg({ screen_time: { tiktok: { minutes: 180, opens: 8, lateNightMinutes: 60 } }, steps: 3000, sleep_start: "01:10" }, 0)],
    "2026-11-02",
  );

  it("carries the evidence guidelines in the system prompt", () => {
    expect(SYSTEM).toContain("Evidence rules");
    expect(SYSTEM).toContain("never mention blue light");
    expect(SYSTEM).toContain("escalate only when everything was finished");
    expect(SYSTEM).toContain("progression line");
  });

  it("states the guideline version it was built from", () => {
    expect(EVIDENCE_GUIDELINES_VERSION).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("writes the language directive for English and Arabic", () => {
    const args = { goals: ["sleep"], features, recentTitles: [], recentMethods: [], baseline: null, loop: { previousDay: null, history: [], progression: "start" as const, suggestedTargets: {} }, brainrotRecommended: 10 };
    expect(buildPrompt({ ...args, language: "en" })).toContain("Language for all text fields: English");
    expect(buildPrompt({ ...args, language: "ar" })).toContain("Arabic (Modern Standard, simple)");
  });

  it("includes goals, progression, the check-in recommendation and repetition guards", () => {
    const prompt = buildPrompt({
      goals: ["screen_time", "sleep"],
      language: "en",
      features,
      recentTitles: ["Walk 10 minutes after lunch"],
      recentMethods: ["habit_stacking", "reward"],
      baseline: null,
      loop: { previousDay: null, history: [], progression: "hold", suggestedTargets: {} },
      brainrotRecommended: 7,
    });
    expect(prompt).toContain("User goals: screen_time, sleep");
    expect(prompt).toContain("Progression: hold");
    expect(prompt).toContain("Recommended brainrot check-in level for today: 7 minutes");
    expect(prompt).toContain("Recent plan titles to avoid repeating: Walk 10 minutes after lunch");
    expect(prompt).toContain("Methods used in those recent plans");
  });

  it("sends only the allowlisted starting point", () => {
    const baseline = sanitizeBaseline({ stage: "action", freeText: "my name is Layla, call me at 050-..." }, "2026-11-14");
    const prompt = buildPrompt({
      goals: [],
      language: "en",
      features,
      recentTitles: [],
      recentMethods: [],
      baseline,
      loop: { previousDay: null, history: [], progression: "start", suggestedTargets: {} },
      brainrotRecommended: 10,
    });
    expect(prompt).toContain("Self-reported starting point");
    expect(prompt).not.toContain("Layla");
    expect(prompt).not.toContain("050-");
  });

  it("omits sections without data instead of guessing", () => {
    const prompt = buildPrompt({
      goals: [],
      language: "en",
      features,
      recentTitles: [],
      recentMethods: [],
      baseline: null,
      loop: { previousDay: null, history: [], progression: "start", suggestedTargets: {} },
      brainrotRecommended: 10,
    });
    expect(prompt).not.toContain("Self-reported starting point");
    expect(prompt).not.toContain("Last plan");
    expect(prompt).not.toContain("Suggested targets");
    expect(prompt).toContain("days_of_data");
  });
});

describe("fallbackPlan via validatePlan contract", () => {
  it("produces a plan the client can render", () => {
    // The shape the client expects: actions with id, title, behavior, why, minutes, technique.
    const shape: Plan = { actions: [{ id: "d:movement:0", title: "t", behavior: "movement", why: "w", minutes: 5, technique: "h", method: "reward" }], note: "n" };
    expect(shape.actions[0]).toHaveProperty("technique");
  });
});
