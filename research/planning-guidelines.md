# Planning guidelines for Sukoon's AI planner (evidence-based)

This is the actionable rulebook distilled from `literature-review.md` and `evidence-map.md`.
The concise machine version of these rules lives in
`supabase/functions/generate-plan/guidelines.ts` (`EVIDENCE_GUIDELINES`, versioned) and is
injected into the Gemini system prompt. This document records the *why* behind each rule and
the exact numbers where the evidence supports them. Where the evidence is silent, the rule
is marked **[product decision]** and must never be described to users as scientific.

## G1. Screen time: read patterns, not verdicts

- Total daily screen minutes is a **weak** well-being signal (Orben & Przybylski 2019:
  ≤0.4% variance). Never alarm-frame volume; never build the whole plan on total minutes
  alone.
- Short-form video minutes are the highest-signal screen number (Nguyen 2025: attention
  r=−.38, inhibitory control r=−.41). When SFV minutes are the standout number, the
  intervention should target **follow-through and stopping**, not guilt about volume:
  stopping points before opening the app, decided session ends, replacing the last session
  of the day.
- Fragmentation signal: many opens relative to minutes (opens-per-hour high) → intentional
  stopping-point intervention (implementation_intention / environment_restructuring).
- Late-night minutes (minutes after 23:00) + inconsistent bedtime → sleep-environment
  intervention first (phone charging outside the bedroom, wind-down displacement), not a
  generic "scroll less".
- Reductions are **baseline-relative** and modest: 10–20% steps down from the user's own
  recent average per week, never a universal cap. A user at 30 min/day of SFV needs a
  *different* intervention (mostly anchoring what already works, protecting sleep/focus
  windows) than a user at 4 h/day (needs session-boundary structure + one substitution
  action). Same metric, different plan.
- Passivity vs activity: with low uplifting share or high comparison tone, prefer
  substitution ("message one friend while you have your evening tea") over reduction
  (Verduyn 2017; Tang 2026: loneliness r=0.33, boredom r=0.42).
- **[Product decision]** Screen-time targets (`short_video_minutes`, `screen_time_minutes`)
  clamp to 15–360 / 60–720 min as before; these bounds are app contracts, not science.

## G2. Brainrot check-in limit: a personal intervention, not a safety rating

- "Brainrot" is a product concept with **no clinical counterpart** and **no validated
  universal threshold**. The 5–20-minute range with a 10-minute default is retained because
  10 minutes is the one episode length experimentally tied to a measurable harm
  (prospective-memory degradation, Chiossi 2023) — a defensible interruption anchor.
- Server-side recommendation ladder (`recommendBrainrotLimit`), computed from measured data:
  - No measured brainrot minutes and no box openings → **10** (default).
  - Measured brainrot minutes already low (≤10 min/day avg) and box rarely opened → may
    relax up to **15**. Higher values (20) only when the model has a data-backed reason.
  - Measured brainrot minutes high (≥30 min/day avg), **or** the box opened ≥2 times in
    14 days, **or** the user has a `screen_time` goal → tighten toward **5–8**.
  - Rising trend in brainrot minutes → one notch tighter than the static ladder.
- The limit is always described to the user as their personal session target, never as
  "the safe amount". The prompt must not imply that any value is scientifically certified.

## G3. Sleep: regularity first, duration floor, no blue light

- Primary sleep target is **consistency**: keep bed/wake within a narrow band on most days
  (Windred 2024: regularity outpredicts duration; Phillips 2017: irregular sleepers have
  delayed circadian phase). The existing `bedtime_spread_minutes` feature steers this:
  spread ≥75 min → consistency is the plan focus; <45 min with adequate duration → protect
  what works.
- Duration floor when sleep data is missing: **7+ hours most nights** (Watson 2015). Never
  prescribe a specific ideal bedtime.
- Bedtime phone rule targets **use in bed / after lights out** and the sleep window's
  displacement (Exelmans 2016), not general evening minutes and never "blue light"
  (Hartstein 2024: no adult consensus on light; the term is banned in validation).
- Environment restructuring (phone charged outside the bedroom, book by the bed) is the
  highest-value concrete action for heavy late-night users; wind-down actions must name a
  real anchor ("when you get into bed", "after you brush your teeth").

## G4. Movement: baseline-relative steps, break up sitting

- Step targets are set from the user's measured recent average (or baseline answer band
  when no measurement exists), moving one rung at a time:
  - <3,000 avg → first target 4,000–5,000 (Ding 2025: benefits already substantial by ~4k)
  - 3,000–6,000 → +1,000–1,500
  - 6,000–8,000 → +500–1,000 (approaching the 6–8k plateau for 60+)
  - 8,000–10,000 → maintain; 10,000+ → maintain only (Paluch 2022: past the plateau).
  Never jump an inactive user to 10,000. "Some is better than none" (WHO 2020).
- Long sedentary sessions → a 2-minute light movement break (Dunstan 2012: light intensity
  suffices). No disease-risk claims; frequency is approximate ("during a long sitting
  block").
- Hot climate: early morning/evening/indoor options (existing rule, kept).

## G5. Behaviour-change methods: match method to barrier

Evidence-ordered defaults (Gollwitzer & Sheeran 2006 d=0.65; Michie 2009 d≈0.42 for
self-monitoring + control-theory cluster):

| Barrier (COM-B diagnosis) | Method | Why |
|---|---|---|
| Action never starts (opportunity/cue missing) | `implementation_intention` | Strongest single technique (d=0.65); delegates initiation to a cue |
| New behaviour needs to stick | `habit_stacking` on an existing anchor | Cue consistency drives automaticity (Lally 2010) |
| Environment causes the problem (phone by the bed, snacks in sight) | `environment_restructuring` | COM-B opportunity lever; endorsed by NSF consensus for sleep |
| User needs to notice patterns | `self_monitoring` | Highest-heterogeneity explainer (Michie 2009) |
| Momentum exists and user is committed | `graded_task` (one small stretch per plan) | Difficulty must match commitment (Locke & Latham 2002) |
| Motivation dips | `reward` (small, after the action) + autonomy framing | Fogg: simplify + timely prompts; SDT: no pressure |
| Isolation | `social_support` | SDT relatedness |

- Stage mapping (kept from the existing prompt): precontemplation/contemplation →
  self_monitoring and easy wins; preparation → implementation_intention; action →
  habit_stacking or graded_task; maintenance → environment_restructuring and slip protection.
- Confidence 1–2 → every action ≤10 minutes (Fogg: simplify when ability/motivation low).
- Motivation: identified/intrinsic → link why to what they gain; introjected/external →
  offer a choice, plain reason, never pressure (Ryan & Deci 2000).
- Never name stage, confidence or motivation to the user.

## G6. Adaptive difficulty (replaces "completion → step_up")

Old logic: every action done → step_up; anything missed → ease. Evidence says completion
alone is the wrong signal (Locke & Latham: commitment moderates hard goals; Fogg: simplify
on low ability; Lally: one missed day is harmless). New ladder (`progression()`):

- **start** — no previous plan.
- **step_up** — only when *everything* was done **and** every measurable target whose
  number was recorded was met **and** the user is not disengaged. Then exactly one action
  may be a small stretch (a few minutes or one grade harder), never all of them.
- **hold** *(new)* — most actions done (≥half), or done-all with a missed target despite
  data, or targets met but some manual actions missed. Difficulty stays the same; change
  the *composition*, not the dose.
- **ease** — half or more missed, or any measurable target badly missed (measured >1.5×
  target for at-most metrics, <0.5× for at-least), or the user is disengaged (no completed
  plan day in the last 2 recorded history days). Everything smaller and easier to start;
  fresh-start framing that keeps their progress.
- Suggested targets: met → ~10% harder; missed → ~10% easier; **badly missed → 25% easier**
  (Fogg: lower the bar proportionally). All clamped and rounded as before.
- Completion streaks never override measured behaviour: a user completing all actions while
  their screen minutes rise gets `hold`, not `step_up`, when targets are the signal.

## G7. Variety and repetition prevention

- Avoid repeated titles (existing), **and**: rotate methods across days (the prompt receives
  methods used in the last 3 plans), keep at most 2 actions on the same behaviour unless
  goals require it, and vary the *kind* of action across days: one movement, one screen
  boundary, one anchor/protection, one mood/substitution — matched to the day's focus.
- An action the user consistently ignored may be brought back **smaller and reworded** at
  most once, never framed as catching up (existing rule, kept).

## G8. Tone, framing and engagement

- Warm, plain, autonomy-supportive. Never shame; never moral-panic (Orben 2019; SDT).
- Missed days are normal (Lally): never list what was missed, never "catch up", never
  "failed/lazy/should have/guilt" (banned words enforced in validation), no em dashes, no
  exclamation marks, no emoji (existing style, kept).
- Every `why` ties to one measured number when one exists; only numbers from the data.
- Notes may acknowledge milestones (streak milestones 3/7/14/30/50, measurable-target wins)
  as recognition of *progress the user chose*, never as leaderboard framing (Johnson 2016;
  Ingalls 2026: streak loss grief — keep streaks forgiving).
- No medical claims; resting HR and sleep are wellbeing signals only (existing, kept).
- No unsupported framings: "blue light" banned in validation; no "detox" abstinence
  challenges; no universal thresholds presented as science.

## G9. What the prompt must NOT receive (privacy)

Only numeric daily aggregates and allowlisted baseline answers (as today). No captions,
OCR, screenshots, video content, account names, distress minutes, or free text. The
guideline layer is static developer text, not user data.
