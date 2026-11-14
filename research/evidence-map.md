# Evidence map: research findings → Sukoon features

This table maps each research finding to the Sukoon feature(s) it supports, the feature's
current state, and the change made (or deliberately not made). Full citations are in
`references.bib`; per-paper detail in `notes/`.

| # | Finding (evidence strength) | Source | Sukoon feature touched | Status before | Change |
|---|---|---|---|---|---|
| 1 | Total screen time explains ≤0.4% of well-being variance (STRONG) | Orben & Przybylski 2019 | Plan tone, intervention selection | Screen minutes could drive the whole plan | Planner treats total minutes as one weak signal; never alarm-frames volume |
| 2 | Heavy SFV use ↔ weaker attention (r=−.38) and inhibitory control (r=−.41); mental health r=−.21 (STRONG association, correlational) | Nguyen et al. 2025 | Focus selection, screen_time actions | Generic "reduce screen time" actions possible | Planner prioritises follow-through/stopping-point interventions for SFV, and supports `short_video_minutes` targets |
| 3 | Problematic-pattern use (loss of control), not routine minutes, carries the risk signal (STRONG meta-analytic contrast) | Tang et al. 2026 | Check-ins, target design | Boxes fire on minutes only | Check-in box stays an interrupt (correct design); planner asks for session-boundary/stopping-point actions when opens are frequent relative to minutes |
| 4 | 10-minute SFV break degraded prospective memory 80%→49% (MODERATE, one experiment) | Chiossi et al. 2023 | Brainrot box threshold default | Default 10 min | Default 10 kept and now *justified* in code/comments as the one experimentally studied episode length; range 5–20 documented as behavioural config, not science |
| 5 | No validated universal threshold for daily/session brainrot minutes (UNSUPPORTED) | Review conclusion | Brainrot limit | Presented with implicit scientific feel | Limit framed as personal adaptive target; server computes a data-driven recommendation; prompt forbids presenting it as a safety limit |
| 6 | Passive use ↓ well-being via comparison; active use neutral/positive (STRONG review) | Verduyn et al. 2017 | Feed tone handling | Uplifting share already reinforced | Planner adds substitution actions (swap a passive session for interaction/real activity) and never pathologises passive use |
| 7 | Detox/abstinence evidence mixed, sometimes negative (STRONG review of 21 studies) | Radtke et al. 2022 | Intervention style | — | Planner prescribes bounded, targeted reductions with autonomy to adjust; no abstinence challenges |
| 8 | Sleep regularity predicts mortality more strongly than duration (STRONG, observational) | Windred et al. 2024 | Sleep targets | Bedtime spread was computed but under-used | Bedtime *consistency* is now a first-class plan focus (anchor wake time, narrow band); bedtime spread steers target choice |
| 9 | Adults need 7+ h on a regular basis (MODERATE consensus) | Watson et al. 2015 | Sleep psychoeducation | — | "7+ hours most nights" used as floor when sleep data missing; no single bedtime prescribed |
| 10 | Phone use after lights out ↔ worse sleep, especially younger adults (MODERATE) | Exelmans & Van den Bulck 2016 | Sleep environment action | Generic charge-phone-outside fallback | Late-night app minutes + inconsistent bedtimes select a sleep-environment intervention; evidence note kept out of user copy |
| 11 | NSF panel: content arousal plausible; light effects in adults NOT consensus (UNSUPPORTED for blue light) | Hartstein et al. 2024 | Prompt rules | Risk of "blue light" advice | "Blue light" framing banned in validation; displacement/arousal/environment framings used instead |
| 12 | Steps plateau 8–10k (<60) / 6–8k (60+); benefits from ~4k (STRONG) | Paluch 2022; Ding 2025 | Step targets | 10%-based stepping from previous target, clamped 1k–20k | Target ladder anchored to research plateaus; low-baseline users get meaningful early milestones (4k band); titles may state the research context only via generic benefit wording |
| 13 | WHO: some activity > none; no safe sitting threshold (STRONG guideline) | Bull et al. 2020 | Movement actions | — | Planner avoids inventing sitting quotas; "some is better than none" framing for inactive users |
| 14 | 2-min light breaks every ~20–30 min during sitting cut glucose/insulin ~25% (MODERATE, lab) | Dunstan et al. 2012 | Long-session pairing | — | Planner may pair a screen-break action with a light movement break; no disease-risk claims |
| 15 | Implementation intentions: median d=0.65 (STRONG) | Gollwitzer & Sheeran 2006 | `how` field quality | Already required concrete cues | Kept and tightened: cue+action format; highest-value method for preparation-stage and action-stage users |
| 16 | Habits: median 66 days (18–254); one missed day is harmless (MODERATE) | Lally 2010; Gardner 2012 | Streak messaging, plan tone | Repair window exists (48h) | Missed day must be framed as normal; planner never frames any day as "catching up" (already enforced) and note wording updated |
| 17 | Self-monitoring + goals/feedback/review d≈0.42 vs 0.26 (MODERATE) | Michie 2009 | Measurable targets + streak feedback | Targets exist | Suggested targets improved to respond to *measured attainment*, not just done-flags; big misses ease 25% not 10% |
| 18 | Specific goals > vague; difficulty must match commitment (STRONG theory) | Locke & Latham 2002 | Progression logic | Any fully-done plan auto `step_up`; any partial auto `ease` | New adaptive ladder: step_up requires full completion **and** targets met and no disengagement; new `hold` level; ease after partial misses; simplify-when-disengaged |
| 19 | B=MAP: low motivation/ability → simplify, don't push (MODERATE heuristic) | Fogg 2009 | Disengagement response | Inactive users got a "fresh start" framing | Disengagement (2+ inactive days) forces smaller actions and lighter plans regardless of yesterday's completion |
| 20 | Autonomy support sustains behaviour; external pressure fragile (STRONG) | Ryan & Deci 2000 | Wording, choice | No-shame rules existed | Prompt explicitly offers choice for introjected/external motivation and forbids pressure (kept, sharpened) |
| 21 | COM-B: diagnose barrier before intervening (STRONG framework) | Michie 2011 | Method selection | Stage mapping existed | Method selection now also follows observed barrier type (fragmentation → stopping point; low sleep opportunity → environment change) |
| 22 | Gamification: mixed effects; added value of game elements unproven (MODERATE); streak loss causes transient grief (EMERGING) | Johnson 2016; Ingalls 2026 | Streak framing | Freeze/repair design already forgiving | Planner celebrates milestones without leaderboard/punishment framing; streak kept as commitment device |
| 23 | Behavioural activation beats controls for low mood, SMD −0.74 (STRONG) | Ekers 2014 | Low-tone pathway | Rule 8 mood-lifting action | Kept and grounded: small concrete value-consistent actions, without naming mood |

## Deliberately unchanged

- **Privacy architecture:** only numeric daily aggregates and allowlisted baseline answers
  reach Gemini. Research documents are development-time resources and never shipped to the
  model or the app.
- **Schema contract:** `focus`, `actions[]` (title/behavior/minutes/why/how/method/target?),
  `note`, `brainrot_limit_minutes` unchanged, so the client (`planToNewActions`, targets
  evaluation, streak engine) needs no migration.
- **Client progression engine:** unchanged; the server-side `progression.ts` gains the new
  adaptive ladder which the app feeds via existing `previousDay`/`history` payloads.
