# Sukoon literature review: what the science says about screens, sleep, movement, and behaviour change

Compiled November 2026 for the Sukoon planning-agent redesign. This review is based on
peer-reviewed sources wherever they exist, prioritising meta-analyses, systematic reviews,
consensus statements, and randomised controlled trials. 21 open-access full texts are
preserved in `research/papers/` (see `references.bib` for all citations). Per-paper detail,
methodology, samples, findings and limitations are in `research/notes/*.md`.

**Evidence legend used throughout**

| Rating | Meaning |
|---|---|
| **STRONG** | Meta-analysis / systematic review / authoritative guideline / consistent experimental findings |
| **MODERATE** | Individual controlled studies, large longitudinal cohorts, or consensus translations of stronger evidence |
| **EMERGING** | Observational findings, small or preliminary studies |
| **UNSUPPORTED** | Claims that cannot be reliably substantiated — recorded here so the product does not rely on them |

---

## 1. Screen time and short-form video (Topic A)

### 1.1 Total screen time is a weak signal (STRONG)

Orben & Przybylski (2019) analysed 355,358 adolescents with specification-curve analysis and
found digital technology use explains **at most 0.4% of the variance** in well-being. The
direction is negative but the effect is very small. **Product consequence:** total daily
screen minutes must never be framed as alarming on their own, and volume alone must not
select the intervention.

### 1.2 Short-form video is the highest-signal screen category (STRONG for association, MODERATE for causation)

Two independent meta-analyses converge:

- Nguyen et al. (2025), *Psychological Bulletin*: 71 studies, N=98,299. Higher SFV use is
  associated with poorer cognition (r = −.34), with **attention (r = −.38)** and
  **inhibitory control (r = −.41)** the strongest subdomains; poorer mental health
  (r = −.21; stress r = −.34, anxiety r = −.33). No association with body image or
  self-esteem.
- Tang et al. (2026), *JMIR*: 58 studies, N=96,676. Depression r=0.24, anxiety r=0.26,
  stress r=0.41, loneliness r=0.33, boredom r=0.42. Crucially, **problematic-pattern use**
  (loss of control, failed stopping) carries the association (well-being r = −0.25) while
  **routine time/frequency is small and often non-significant** (e.g., anxiety r = −0.02, NS).

Both are dominated by cross-sectional designs; reverse causation (poor mood → more
scrolling) is not excluded. The best *causal* evidence is narrow:

- Chiossi et al. (2023), CHI (N=60): a **10-minute TikTok break** — but not Twitter, YouTube
  or rest — degraded prospective-memory performance, with correct responses dropping from
  ~80% to ~49%. Format matters: rapid context switching + short videos specifically impairs
  keeping intentions.
- Hunt et al. (2018) RCT (N=143): limiting social media to 10 min/platform/day for 3 weeks
  reduced loneliness and depression.
- Chen et al. (2026, preregistered, N=502, device-measured): heavier SFV use associated with
  **poorer episodic memory**, but *not* with sustained attention — emerging and correlational.

### 1.3 There is no validated daily threshold (UNSUPPORTED as a universal number)

No study establishes a daily SFV minute threshold above which harm reliably begins, nor an
RCT showing "cutting X minutes/day improves well-being by Y". Self-reported screen time also
correlates only weakly with logged use (Parry et al. 2021, cited from abstract). **Product
consequence:** any minute threshold Sukoon uses (targets, check-in box) is a *behavioural
intervention choice*, not a clinically established limit, and should be set relative to the
user's own baseline and framed as a personal target.

### 1.4 Session length vs total minutes: open question (EMERGING / gap)

No open-access study directly compares continuous-scroll session length against total daily
minutes as predictors of harm. What exists: Chiossi's 10-minute *episode* manipulation and
the problematic-use literature (frequency of failed stopping). The app's per-session
check-in design is defensible as an interruption mechanism (Chiossi) but session-length
"danger curves" would be an unvalidated assumption. **Product consequence:** keep the
check-in as an interrupt + self-monitoring tool; do not present session minutes as a
scientific risk meter.

### 1.5 Passive vs active use (STRONG)

Verduyn et al. (2017) review: **passive** consumption (browsing without interacting)
correlates negatively with well-being via social comparison and envy; **active** use
(messaging, interacting) is neutral-to-positive. Combined with Tang et al.'s boredom
(r=0.42) and loneliness (r=0.33) coefficients, the strongest quality-of-use levers are
substitution (replace passive scrolling with interaction or a non-feed activity), not
just reduction.

### 1.6 Digital detox / blanket abstinence (STRONG review, INCONSISTENT findings)

Radtke et al. (2022) systematically reviewed 21 intervention studies (N=3,625, 12 RCTs):
effects are **mixed and heterogeneous** — some positive, some null, some negative for
well-being. **Product consequence:** do not prescribe abstinence challenges. Prefer
bounded, targeted reductions with short horizons, framed around what the user protects
(focus, sleep), with autonomy to adjust.

### 1.7 Do not moral-panic (product tone)

Given 1.1 and the modest correlational sizes, copy must emphasise agency and context.
Nguyen et al. and Tang et al. do *not* support claims like "short videos damage your
brain"; they support "heavy short-form use tends to come with weaker attention and
self-control, and cutting down can help you follow through on plans."

---

## 2. Brainrot and content quality (Topic B)

"Brainrot" in Sukoon (absurd meme / AI-generated short-form content, labelled on-device)
has **no clinical or scientific counterpart**. It is a product concept. The closest
research constructs are: problematic short-video use (Tang et al. 2026), over-stimulating
rapid-cut content and context switching (Chiossi et al. 2023), and attention/inhibitory
control correlates of SFV use (Nguyen et al. 2025). What can be defensibly said:

1. **Heavy SFV use is associated with weaker attention and self-control** (STRONG
   association, correlational).
2. **A 10-minute SFV break measurably degrades intention follow-through in a lab setting**
   (MODERATE; one experiment).
3. **Loss-of-control patterns, not minutes, are the better risk signal** (STRONG
   meta-analytic contrast: problematic vs routine use, Tang et al.).
4. **No defensible universal threshold exists for "brainrot minutes" per day or per
   session** (UNSUPPORTED). The existing 5–20-minute check-in window with a 10-minute
   default is therefore **an arbitrary but reasonable product decision**, not a scientific
   limit. It is defensible only as: (a) an interruption/self-monitoring device at the one
   experimentally studied episode length (~10 min), and (b) a configurable intervention
   tuned to the individual's measured behaviour.

**Product consequence:** the planner should treat the brainrot check-in threshold exactly
that way — a personal, adjustable intervention anchored at 10 minutes, tightened when the
user's measured brainrot minutes or box openings are high and they have a screen-time goal,
relaxed when their measured brainrot minutes are already low — and never present it as a
safety rating. Repetitive/high-stimulation content is better addressed through the
app's own behaviour (frequency of long sessions, night scrolling) than through the label
alone.

---

## 3. Sleep and bedtime behaviour (Topic C)

### 3.1 Regularity beats duration as a health marker (STRONG, observational)

Windred et al. (2024), UK Biobank (60,977, ~1,859 deaths): the Sleep Regularity Index
predicted all-cause mortality **more strongly than duration** (top-4-quintile HRs 0.52–0.83
vs 0.69–0.89 for duration; adding duration to the SRI model did not improve fit). Phillips
et al. (2017) adds mechanism: irregular sleepers had delayed circadian timing (DLMO ~00:08
vs ~21:32) and flatter light-exposure rhythms. **Product consequence:** the planner's sleep
actions should target *consistency* — a stable wake anchor and bed/wake times within a
narrow band on most days — not a universal ideal bedtime (which no study supports).

### 3.2 Duration floor (MODERATE, consensus)

AASM/SRS consensus (Watson et al. 2015): **7 or more hours** on a regular basis for adults
18–60; regularly <6 h is associated with adverse outcomes; individual need varies.

### 3.3 Bedtime phone use (MODERATE)

Exelmans & Van den Bulck (2016), N=844 adults: messaging/calls **after lights out**
predicted worse sleep quality, later rise time, insomnia and fatigue. Effects concentrated
in younger adults. The mechanism debate is settled enough: the National Sleep Foundation
consensus (Hartstein et al. 2024) endorsed that pre-sleep screen **content** impairs sleep
and that behavioural strategies (quiet hours, phone charging away from bed) attenuate harm,
but **explicitly failed to reach consensus that screen light impairs adult sleep**.

### 3.4 Blue-light claims are effectively unsupported for adults (UNSUPPORTED)

Phone-level light effects on melatonin/alertness are small in experimental work, and the
NSF panel did not reach consensus on light effects in adults. **Product consequence:** the
planner must never use "blue light" framings. The defensible levers are (a) content
arousal near bedtime, (b) sleep-window displacement, (c) environment restructuring
(charge phone outside the bedroom — the app's existing fallback action is well aligned).

---

## 4. Physical activity and movement (Topic D)

### 4.1 Steps: set targets from the user's baseline (STRONG)

- Paluch et al. (2022), 15 cohorts, 47,471 adults: mortality risk falls progressively to a
  plateau at **8,000–10,000 steps/day (under 60)** and **6,000–8,000 (60+)**.
- Ding et al. (2025), 57 studies: vs 2,000 steps/day, 7,000 steps/day is associated with
  47% lower all-cause mortality, 38% lower dementia, 22% fewer depressive symptoms;
  benefits are already substantial at ~4,000 steps (36% lower all-cause mortality);
  10,000 adds only marginal benefit for most outcomes.

**Product consequence:** 10,000 is a marketing number, not a threshold. A sedentary user
moving 2,500 → 4,000 gains more than an active user 9,000 → 11,000. Targets should be
baseline-relative increments (see planning-guidelines.md).

### 4.2 WHO framing (STRONG, guideline)

Bull et al. (2020): adults 150–300 min/week moderate or 75–150 vigorous; strengthening
2+ days/week; **"some is better than none"**; sedentary time should be reduced and broken
up, but the guideline **declines to quantify a safe sitting threshold** — so the planner
must not invent one.

### 4.3 Movement breaks (MODERATE, causal proof-of-concept)

Dunstan et al. (2012), lab crossover (N=19): 2-minute light-walking breaks every 20 min
during 5 h sitting cut postprandial glucose ~25% and insulin ~23%; light intensity was as
effective as moderate. Real-world frequency thresholds are not established — a good
concrete action ("stand and walk 2 minutes during a long sitting block") is defensible;
precise disease-risk claims are not.

---

## 5. Behaviour change and habit formation (Topic E)

### 5.1 Implementation intentions (STRONG)

Gollwitzer & Sheeran (2006), 94 tests (~8,461 participants): if–then planning improves
goal attainment, **median d = 0.65**, including for health goals; mechanism is delegated
initiation (the cue triggers the action). This is the single highest-yield technique
available to a planner: every "how" field should be a concrete when/where cue.

### 5.2 Habit formation timelines (MODERATE)

Lally et al. (2010): median **66 days (range 18–254)** to automaticity plateau; missing one
day did not measurably harm formation; cue consistency matters more than raw repetition.
Gardner et al. (2012) translate this into advice: **small** changes, **consistent context**,
**self-monitoring**. Never promise "21 days"; never treat a missed day as a failure event.

### 5.3 Self-monitoring + feedback (MODERATE)

Michie et al. (2009) meta-regression (122 evaluations, N=44,747): interventions pairing
self-monitoring with other control-theory techniques (goals, feedback, review) reached
**d ≈ 0.42 vs 0.26**; self-monitoring alone explained the most heterogeneity. The daily
plan + measurable targets + streak feedback is the app's self-monitoring layer.

### 5.4 Goal setting — specific yes, automatically harder no (STRONG theory)

Locke & Latham (2002): specific goals beat vague ones, but **difficulty must match
commitment**; hard goals without commitment cause abandonment. Combined with Fogg (2009)
B=MAP — when motivation or ability is low, the correct response is to **simplify**, not to
add motivating copy — the evidence says: **never auto-escalate difficulty on completion
alone**; escalate only with demonstrated success *and* commitment signals; simplify after
misses, proportionally.

### 5.5 Self-determination theory — autonomy over pressure (STRONG)

Ryan & Deci (2000): autonomy, competence, relatedness sustain behaviour; external/pressured
regulation is fragile and crowds out intrinsic interest. Wording must be autonomy-supportive
("your call", offer choices), celebrate progress against the user's own baseline (competence),
and never shame.

### 5.6 COM-B — diagnose the barrier (STRONG framework)

Michie et al. (2011): behaviour needs Capability, Opportunity, Motivation. A missed action
should be diagnosed before being responded to: if the person couldn't fit it in
(opportunity), simplify the schedule or move the anchor; if they didn't know how
(capability), make the action more concrete; only if it's motivation should the response be
encouragement.

### 5.7 Streaks and gamification (EMERGING; engagement evidence mixed)

Johnson et al. (2016) systematic review: 59% positive / 41% mixed effects; the *added value
of game elements* is largely unproven; no leaderboards for a wellbeing app. Ingalls et al.
(2026), PLoS ONE (N=17, qualitative): long-streak runners showed short-term grief and some
ran injured to protect the streak. Duolingo-style streaks are a **commitment device with a
known backfire mode** — they must stay forgiving (the app's freeze/repair design matches
this) and must never become the primary motivation.

### 5.8 Behavioural activation for low mood (STRONG)

Ekers et al. (2014), 26 RCTs: behavioural activation (small, concrete, value-consistent
actions) beats controls (SMD −0.74) and matches antidepressant medication at point
estimate. Justifies "gentle mood-lifting action" pathways without naming mood.

---

## 6. Overall implications for Sukoon (summary)

1. **Minutes are inputs, not verdicts.** Use measured numbers to choose where to help;
   never frame them as health verdicts.
2. **Patterns over volume:** late-night scrolling, failed stopping, lost intentions and
   boredom are the actionable signals; total minutes alone is a weak signal.
3. **Baseline-relative targets only** (steps, screen minutes, brainrot limit). No
   universal thresholds presented as science.
4. **Regularity first** for sleep; no "ideal bedtime"; no blue light.
5. **If–then concreteness** in every action; methods matched to stage, confidence,
   motivation.
6. **Simplify on struggle; escalate only on demonstrated success with commitment.**
7. **Autonomy-supportive, warm, never shaming**; streaks forgiving; no alarm framing.
8. **Document uncertainty:** where the literature is silent (session-length curves,
   brainrot thresholds), the product says "your personal target", never "the safe limit".

## 7. Cited sources not preserved as PDFs

- Parry, D. A., et al. (2021). A systematic review and meta-analysis of discrepancies
  between objective and self-reported digital media use. *Nature Human Behaviour*,
  DOI 10.1038/s41562-021-01117-5 (closed access; cited from abstract).
- Arouch et al. (2025). medRxiv preprint, DOI 10.1101/2025.08.27.25334540 (EMERGING
  corroboration; the preprint DOI often mis-attributed to Nguyen et al.).
