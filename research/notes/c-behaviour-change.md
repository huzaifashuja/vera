# C. Behaviour change science and engagement

Topic: habit formation, implementation intentions, COM-B, self-monitoring, goal setting,
self-determination theory, graded tasks/behavioural activation principles, gamification and streaks.
Collected for the Sukoon wellbeing app. All PDFs are legal open-access copies (verified: first bytes `%PDF`).

---

## 1. The behaviour change wheel (COM-B)

- **Title:** The behaviour change wheel: A new method for characterising and designing behaviour change interventions
- **Authors:** Michie, S., van Stralen, M. M., West, R.
- **Year:** 2011
- **Journal:** Implementation Science 6:42
- **DOI/permanent URL:** 10.1186/1748-5908-6-42 (PMC3096582)
- **PDF path:** `research/papers/michie2011-comb.pdf` (~1.5 MB)
- **Methodology:** Synthesis of 19 existing frameworks of behaviour change interventions into a single over-arching framework; builds the COM-B model (Capability, Opportunity, Motivation → Behaviour), maps 9 intervention functions (education, persuasion, incentivisation, coercion, training, restriction, environmental restructuring, modelling, enablement) and 7 policy categories, plus the 8-step BCW design process and APEASE criteria (Acceptability, Practicability, Effectiveness, Affordability, Side-effects, Side-effects/acceptability) for choosing components.
- **Sample size:** N/A (framework synthesis, no empirical participants)
- **Main findings:** A behaviour needs (1) Capability — psychological and physical; (2) Opportunity — physical and social; (3) Motivation — reflective and automatic. Deficits in each domain point to different intervention functions: capability deficit → education/training/enablement; opportunity deficit → environmental restructuring/modelling; automatic motivation → persuasion/incentivisation/enablement. Interventions fail when they target only one source of behaviour (e.g., motivation alone) while capability or opportunity is the real bottleneck.
- **Limitations:** Framework is descriptive rather than predictive; choosing between functions still requires judgement; empirical validation of the wheel's own predictive power is indirect.
- **Evidence strength:** STRONG (the de facto standard taxonomy in behavioural science; high consensus)
- **Implication for Sukoon:** Diagnose before designing. For a missed planner session, don't assume motivation: if the user couldn't fit it in (opportunity) or didn't know how (capability), a reminder that says "you've got this!" (persuasion) will fail. Sukoon's planner should classify barriers into the three COM-B sources when a check-in fails, and pick the matching function: education/how-to tips (capability), schedule restructuring/simplification (opportunity), supportive encouragement (automatic motivation). Use APEASE-style thinking when adding any new feature: prefer the cheapest, least intrusive option that addresses the diagnosed deficit.

---

## 2. Implementation intentions and goal achievement

- **Title:** Implementation intentions and goal achievement: A meta-analysis of effects and processes
- **Authors:** Gollwitzer, P. M., Sheeran, P.
- **Year:** 2006
- **Journal:** Advances in Experimental Social Psychology, vol. 38, pp. 69–119
- **DOI/permanent URL:** 10.1016/S0065-2601(06)38002-1
- **PDF path:** `research/papers/gollwitzer2006-implementation-intentions.pdf` (~4.1 MB) — Archive.org mirror of the author-deposited copy (the file `06GollwitzerSheeran_ImplementationIntentionsAndGoalAchievement.pdf`, originally hosted at Konstanz KOPS; author-sanctioned distribution)
- **Methodology:** Meta-analysis of 94 independent studies (all available controlled tests at the time) of if–then planning ("if situation X occurs, then I will perform response Y"), with moderator analyses by task type and estimated median effect size, plus process analyses of how implementation intentions work (strategic automaticity: the if–cue becomes a strong stimulus to act).
- **Sample size:** 94 independent tests (c. 8,461 participants across studies)
- **Main findings:** Median effect of implementation intentions on goal attainment d = 0.65 (medium-to-large; equivalent to moving someone from the 50th to the 74th percentile). Effects held across the entire spectrum of goals. Effects were medium-to-large even for difficult goals and health goals. The mechanism is not stronger intention but delegated control: the specified situational cue triggers the action more automatically than self-initiated striving.
- **Limitations:** Laboratory-dominant literature at the time; some publication bias plausible; effect size is a median across heterogeneous designs; implementations were made by the participant, not imposed.
- **Evidence strength:** STRONG
- **Implication for Sukoon:** Every plan a user creates should be converted into an if–then form: "If it's 7:30 after breakfast, then I'll do my 10-minute breathing practice." Let the *user* choose the cue and the action (see Ryan & Deci below), and let Sukoon attach a prompt to that exact cue. Prefer cue-based ("when X") over vague time-based prompts ("sometime today"). When a user sets a goal, immediately prompt for the concrete when/where/which — this one field is the highest-yield intervention in the whole planner.

---

## 3. How are habits formed: Modelling habit formation in the real world

- **Title:** How are habits formed: Modelling habit formation in the real world
- **Authors:** Lally, P., van Jaarsveld, C. H. M., Potts, H. W. W., Wardle, J.
- **Year:** 2010
- **Journal:** European Journal of Social Psychology 40(6), 998–1009
- **DOI/permanent URL:** 10.1002/ejsp.674
- **PDF path:** `research/papers/lally2010-habit-formation.pdf` (~165 KB; author-deposited copy in the ISPA institutional repository, handle 10400.12/3364, retrieved via web archive)
- **DOI to cite:** 10.1002/ejsp.674
- **Methodology:** Prospective daily-diary study: 96 volunteers chose one eating, drinking or activity behaviour to perform daily in the same context (e.g., "after breakfast") for 12 weeks; daily self-report habit index (SRHI) ratings modelled as asymptotic curves to estimate time to automaticity plateau.
- **Sample size:** 96 recruited; 82 provided sufficient data for analysis
- **Main findings:** Automaticity increased steeply early and then plateaued (asymptotic curve). Median time to plateau: 66 days; individual range 18–254 days depending on the behaviour, the person and the context complexity. Missing one day did not materially reduce automaticity — the curve is robust to occasional lapses. Exercise behaviours plateaued later than eating/drinking behaviours (more context-dependent).
- **Limitations:** Small, self-selected, largely health-related behaviours of the user's own choosing; 12-week window too short to observe plateau for slow behaviours; no objective automaticity measure; single study (replications with different measures, e.g., Gardner et al. 2022 methodological guidelines, show measurement issues).
- **Evidence strength:** MODERATE (seminal and widely cited, but small and unreplicated in full)
- **Implication for Sukoon:** (1) Never promise "21 days to a habit". Communicate a realistic range: "habits usually take a couple of months — often more — to become automatic, and they vary a lot." (2) Missing a day is not a failure: the evidence shows one missed repetition has no measurable effect; frame streak-break days as "one day doesn't reset anything". (3) Encourage anchoring to a stable existing context (the same time/place/preceding event) — cue consistency matters more than the total count of repetitions.

---

## 4. Making health habitual (habit-formation advice in general practice)

- **Title:** Making health habitual: the psychology of 'habit-formation' and general practice
- **Authors:** Gardner, B., Lally, P., Wardle, J.
- **Year:** 2012
- **Journal:** British Journal of General Practice 62(605), 664–666
- **DOI/permanent URL:** 10.3399/bjgp12x659466
- **PDF path:** `research/papers/gardner2012-habit-bjgp.pdf` (~89 KB, open access at bjgp.org)
- **Methodology:** Evidence-based commentary translating habit-formation research into clinical advice; three principles distilled from the habit literature (including Lally et al. 2010).
- **Sample size:** N/A (commentary)
- **Main findings:** Three principles for habit-based advice: (1) encourage *small changes* (simple behaviours repeat more easily and automate faster); (2) *repeat the behaviour in a consistent context* — same time, place, or preceding event, since context repetition is the mechanism; (3) use *self-monitoring* to notice when the behaviour does/doesn't happen so the cue stays salient. Habits free attention and persist when motivation dips — so they protect long-term behaviour change.
- **Limitations:** Not a trial; the efficacy of "habit advice" delivered this way was not directly tested here; largely extrapolates from small-N studies.
- **Evidence strength:** MODERATE (consensus translation of solid underlying evidence)
- **Implication for Sukoon:** Default planner suggestions should be *small* (minutes, not hours) and tied to an existing daily anchor. The daily check-in is the self-monitoring layer: one tap, same place, same time. Frame completion around "you've done your thing today" (cue consistency) rather than "how hard did you push?" Prefer gentle repetition-anchoring language over performance language.

---

## 5. Self-determination theory

- **Title:** Self-determination theory and the facilitation of intrinsic motivation, social development, and well-being
- **Authors:** Ryan, R. M., Deci, E. L.
- **Year:** 2000
- **Journal:** American Psychologist 55(1), 68–78
- **DOI/permanent URL:** 10.1037/0003-066X.55.1.68
- **PDF path:** `research/papers/ryan2000-sdt.pdf` (~2.3 MB, author-sanctioned copy from selfdeterminationtheory.org)
- **Methodology:** Theoretical review of the SDT family of theories, summarising experimental and longitudinal evidence on intrinsic motivation, internalisation of extrinsic motivation, and the three basic psychological needs.
- **Sample size:** N/A (review; draws on many experimental studies)
- **Main findings:** Three basic psychological needs — *autonomy* (volition), *competence* (effectiveness), *relatedness* (connection) — when supported, yield intrinsic motivation, better performance, persistence and well-being. Motivation varies in quality, not just quantity: external regulation (rewards, punishments, pressure) is *fragile* — it maintains behaviour only while the external contingency is present and undermines intrinsic interest for previously enjoyed activities; identified/integrated regulation (owning one's reasons) is far more stable.
- **Limitations:** Self-determination theory is broad; measurement is via self-report; some lab effects (e.g., undermining) are context-dependent; cultural generalisability debated.
- **Evidence strength:** STRONG (large cumulative experimental literature)
- **Implication for Sukoon:** (1) Wording: autonomy-supportive, not commanding. "What would you like to try today?", "You set the pace", "Here's why this matters — your call." Avoid coercive notifications and shame-based re-engagement. (2) Let users *choose their own* goals, cues and difficulty (choice feeds autonomy). (3) Celebrate progress against the user's own baseline (competence feedback) rather than comparing to others. (4) Offer human connection (shared practices, optional community) rather than only machine scores (relatedness). (5) Avoid heavy external rewards (points-for-everything) that crowd out intrinsic motivation — use badges sparingly and only for self-set milestones.

---

## 6. Goal-setting theory

- **Title:** Building a practically useful theory of goal setting and task motivation: A 35-year odyssey
- **Authors:** Locke, E. A., Latham, G. P.
- **Year:** 2002
- **Journal:** American Psychologist 57(9), 705–717
- **DOI/permanent URL:** 10.1037/0003-066X.57.9.705
- **PDF path:** `research/papers/locke2002-goal-setting.pdf` (~137 KB, university course-hosted copy, University of Baltimore, archived copy verified)
- **Methodology:** Narrative-but-quantitative synthesis of 35 years of laboratory and field studies (400+ studies) on goal setting.
- **Sample size:** N/A (review of hundreds of studies)
- **Main findings:** (1) Specific, difficult goals reliably produce higher performance than vague "do your best" goals — the effect is one of the largest and most robust in organisational psychology. (2) But goal *difficulty must be matched to commitment*: difficult goals work only when the person is committed (self-efficacy, perceived importance); otherwise they cause abandonment. (3) Moderators: feedback on progress (goal effects require feedback), task complexity (for complex tasks, "learn"/mastery goals beat performance goals), ability, and situational resources. (4) Goals can have side effects (narrowing attention, risk-taking) — specific hard goals are tools, not universal defaults.
- **Limitations:** Rooted in work/task motivation contexts; meta-analyses suggest smaller effects in some real-world domains; for complex or wellbeing goals, learning goals and process goals are often better; over-reliance on lab paradigms.
- **Evidence strength:** STRONG (core findings replicated extensively)
- **Implication for Sukoon:** Default to *specific* planner goals ("10 minutes of breathing after breakfast") but not automatically *hard* ones. Difficulty scaling rule: start easy (high early success → competence → commitment); increase difficulty only when the user shows both success *and* expressed readiness (never auto-escalate on completion alone). For complex wellbeing goals, use process/learning goals ("practise noticing when you feel tense") rather than outcome goals. Always pair a goal with visible progress feedback (see self-monitoring).

---

## 7. Effective techniques in healthy eating and physical activity interventions (meta-regression)

- **Title:** Effective techniques in healthy eating and physical activity interventions: a meta-regression
- **Authors:** Michie, S., Abraham, C., Whittington, C., McAteer, J., Gupta, S.
- **Year:** 2009
- **Journal:** Health Psychology 28(6), 690–701
- **DOI/permanent URL:** 10.1037/a0016136
- **PDF path:** `research/papers/michie2009-metaregression.pdf` (~329 KB, University of Exeter repository copy, retrieved via web archive)
- **Methodology:** Systematic review + meta-regression. Intervention content coded reliably into 26 behaviour-change techniques; effects of individual techniques and of a theoretically derived *self-regulation* cluster (self-monitoring + other control-theory techniques: goal setting, feedback, review) on diet/PA outcomes assessed across studies.
- **Sample size:** 122 evaluations, N = 44,747 participants
- **Main findings:** Overall pooled effect size d = 0.31 (95% CI 0.26–0.36, I² = 69%). *Self-monitoring* explained the largest share of among-study heterogeneity (13%). Interventions combining self-monitoring with at least one other control-theory technique were significantly more effective than others (d = 0.42 vs 0.26). No other single technique showed a reliable independent effect once combined techniques were modelled.
- **Limitations:** Meta-regression is observational across studies (confounding of techniques with intervention intensity, duration, population); small cells for some techniques; heterogeneity high; effects are small-to-moderate in absolute terms.
- **Evidence strength:** MODERATE
- **Implication for Sukoon:** Self-monitoring is the single highest-value component — Sukoon's daily check-in deserves the most design attention (low friction, immediate feedback, never shaming). Pair self-monitoring with its control-theory companions (goal setting + feedback + review) for the 0.42-class effect: a weekly "look back at your week" screen that shows the link between plans, check-ins and wellbeing. A tracker alone (no goals/feedback) is the weaker configuration.

---

## 8. Gamification for health and wellbeing

- **Title:** Gamification for health and wellbeing: A systematic review of the literature
- **Authors:** Johnson, D., Deterding, S., Kuhn, K.-A., Staneva, A., Stoyanov, S., Hides, L.
- **Year:** 2016
- **Journal:** Internet Interventions 6, 89–106
- **DOI/permanent URL:** 10.1016/j.invent.2016.10.002 (PMC6096297)
- **PDF path:** `research/papers/johnson2016-gamification.pdf` (~592 KB, QUT ePrints repository copy)
- **Methodology:** Systematic review of empirical studies applying game design elements (points, badges, leaderboards, levels, narrative, avatars) to health/wellbeing; quality assessment, classification by effect type and application domain.
- **Sample size:** 19 empirical studies
- **Main findings:** 59% of studies reported positive effects, 41% mixed effects. Effects were clearer for health-related *behaviours* than for cognitive outcomes. Most studies were of moderate or lower quality; few compared a gamified version against an identical non-gamified version, so the *added value of the game elements themselves* is largely unproven. Engagement effects (usage/retention) were inconsistent.
- **Limitations:** Small number of studies; heterogeneous designs; weak comparators; short follow-ups; domain mostly fitness/consumer apps; possibility of novelty effects.
- **Evidence strength:** MODERATE (about the broad claim; UNSUPPORTED for "gamification itself adds engagement")
- **Implication for Sukoon:** Do not bet retention on points/badges/leaderboards. If any gamification is used: (a) keep it optional and meaning-framed (badge = "you completed 30 mindful mornings you chose", i.e., progress recognition, not reward); (b) never punish or socially rank (leaderboards are risk-prone for wellbeing apps and clash with autonomy/relatedness); (c) treat any gamified feature as an A/B experiment with a non-gamified comparator before adopting it.

---

## 9. Streak mechanics: peer-reviewed evidence

- **Title:** The dark side of streaking: Examining the backfire potential of run streaking in recreational runners who broke a long-term streak
- **Authors:** Ingalls, E. E., Larade, N., Ozakinci, G., Tymowski-Gionet, G., Fleig, L., Dombrowski, S. U.
- **Year:** 2026
- **Journal:** PLoS ONE 21(5), e0317254
- **DOI/permanent URL:** 10.1371/journal.pone.0317254 (PMC13414947)
- **PDF path:** `research/papers/ingalls2026-streaks.pdf` (~522 KB, PLoS open access)
- **Methodology:** Qualitative semi-structured interviews with recreational adult runners who had ended a run streak of ≥100 consecutive days; hybrid deductive–inductive thematic analysis.
- **Sample size:** 17 runners (10 male, 6 female, 1 other gender)
- **Main findings:** Before the streak ended, some runners ran *with injury* and endured streak-related inconvenience to keep the streak alive. Immediately after ending it: sadness, anger, disappointment and relief; several described a weeks-to-months "grieving process". Negative consequences were amplified in runners with high *streak attachment*. No long-term negative consequences; all remained physically active; all still viewed streaking positively overall. Conclusion: small backfire potential, concentrated in highly attached streakers.
- **Limitations:** Single qualitative study, n = 17, self-selected running population, retrospective accounts; findings may not generalise to digital-app streaks (no app-condition experiment here); no quantitative dose–response.
- **Evidence strength:** EMERGING
- **Implication for Sukoon:** Streaks *can* support consistency (they are a commitment device), but streak loss carries short-term negative affect, and rigidity pushes people to perform the behaviour when unwell (running with injury → in Sukoon's domain: practising while exhausted to "keep the flame"). Design rule: make streaks *forgiving and self-set* — e.g., "rest days don't break your streak" or a planned-pause feature; frame streak counts as "days you chose to practise" not "consecutive days or you lose everything"; never send streak-loss shame messages ("your streak died!"); offer a graceful "start again today" path that preserves history. Never let a streak number become the primary motivation (external regulation fragility, §5).

---

## 10. A behavior model for persuasive design

- **Title:** A behavior model for persuasive design
- **Authors:** Fogg, B. J.
- **Year:** 2009
- **Journal / venue:** Proceedings of Persuasive 2009 (4th International Conference on Persuasive Technology, ACM)
- **DOI/permanent URL:** 10.1145/1541948.1541999; model page: https://www.behaviormodel.org
- **PDF path:** `research/papers/fogg2009-behavior-model.pdf` (~509 KB, Stanford Persuasive Technology Lab's own posting of the paper, retrieved via web archive)
- **Methodology:** Conceptual model paper (no new empirical data): the Fogg Behavior Model, B = MAP — a *Behavior* occurs when *Motivation*, *Ability* and a *Prompt* converge at the same moment.
- **Sample size:** N/A (model)
- **Main findings:** If a prompt (trigger) fires when motivation is low OR ability is low, the behaviour fails. Design implication: instead of (only) pumping motivation, make the target behaviour *easier* (increase ability by simplification: fewer steps, smaller actions) and fire prompts at moments of high motivation and high ability. Motivation waves are unstable, so systems should not depend on peak motivation; the most reliable path is to design for simplicity plus well-timed prompts ("hot triggers" placed on the action path).
- **Limitations:** Conceptual framework without direct empirical validation in the paper; conference paper, not peer-reviewed in the journal sense; model is heuristic (what counts as "enough" motivation/ability is unmeasured).
- **Evidence strength:** MODERATE (widely adopted heuristic; little controlled evidence)
- **Implication for Sukoon:** Notification strategy: fire prompts when ability is high (user is likely free/available — respect sleep and quiet hours) and keep the *in-app action tiny* (one tap to start a 3-minute practice, not a multi-step flow). When a user is disengaged (low motivation), the correct response is to *simplify* (offer a 1-minute practice), not to send more motivating copy. Difficulty scaling: on struggle/miss, lower the bar; on consistent easy success, raise it only with user consent.

---

## Evidence gaps and cautions

- **Habit timelines vary hugely.** Lally et al. (2010): median 66 days, range 18–254 days. Any fixed "21/66-day habit" messaging is unsupported; timeline expectations should be wide and per-behaviour.
- **Missing one day is essentially harmless** in the one study that tested it — streak-loss penalties have no evidence basis for habit maintenance and some basis (§9) for transient distress.
- **Streak research is thin.** The main peer-reviewed streak paper is qualitative (n = 17 runners), not an app experiment; industry research (e.g., Duolingo's own blog work) shows large engagement effects but is not peer-reviewed and says little about *wellbeing*; the effect of streak mechanics on mental-health-app users is contested and largely unmeasured.
- **Gamification effects on engagement are mixed** (41% of studies in Johnson et al. 2016 reported mixed/neutral effects), and almost no study compared gamified vs non-gamified versions — the *added value of game elements* is effectively unproven.
- **Gamified ≠ motivating:** SDT warns external regulation is fragile and rewards can crowd out intrinsic motivation; design for autonomy support first, game elements second (or not at all).
- **Self-monitoring works best in combination** (with goals, feedback, review — d 0.42 vs 0.26); a bare tracker is the weaker configuration (Michie et al. 2009).
- **Difficulty escalation on completion alone has no evidence base.** Goal-setting theory requires *commitment* as the moderator for hard goals; Fogg's model says difficulty should be lowered, not raised, when ability/motivation is low. Sukoon rule: never auto-escalate; only offer harder goals when the user opts in.
- **Meta-regression caution:** technique-level findings (e.g., self-monitoring) come from observational pooling of heterogeneous studies; effects are modest in absolute terms (overall d ≈ 0.31) and apps are not the same as face-to-face interventions.
- **Much of the base evidence is lab-dominant** (implementation intentions, goal setting) and populations are WEIR-leaning; effectiveness in a self-directed consumer wellbeing app is plausible but needs Sukoon's own measurement.

### Papers referenced but not downloaded (no legal open-access PDF located)
- None — all ten papers above were obtained as legal open-access PDFs.
