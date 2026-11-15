# Verification of the planner research base

Checked on 2026-11-15. Each DOI was resolved with `https://doi.org/api/handles/<doi>` (all
returned responseCode 1) and compared with the Crossref record
(`https://api.crossref.org/works/<doi>`), one request at a time. Volume and pages missing from
Crossref were taken from PubMed. Claims were checked against the paper's own abstract or results:
the PDFs in `research/papers/` (text extracted locally), PubMed abstracts, Crossref abstracts, or
the publisher or repository record.

Scope: the 29 entries in `references.bib`, the 24 PDFs in `research/papers/`, and every claim with
a number or a "research says" framing in `supabase/functions/generate-plan/guidelines.ts` and
`research/planning-guidelines.md`. Chiossi 2023 and Nguyen 2025 were already verified in
`docs/RESEARCH.md`; they were re-checked here only because the planner leans on them.

## Summary

- 29 references, all real and all resolvable. 16 match the registry exactly (or differ only in
  capitalisation or an online-first date). 13 have a problem in `references.bib`: 12 have wrong
  author given names (one also has a wrong title word), and Chen 2026 is missing its DOI.
- No reference is invented. The two papers cited as 2026 exist as cited: Tang et al. 2026
  (JMIR 28, e82503, published 2026-03-18) and Ingalls et al. 2026 (PLOS One 21(5), e0317254,
  published 2026-05-22). Chen et al. 2026 is a real bioRxiv preprint (posted 2026-10-14, PMC13742517,
  PMID 42999165), not peer reviewed.
- PDFs: all 24 belong to a `.bib` entry, and their title pages agree with the registered records.
  Three are damaged (shorter than the length declared in their own header, so they were cut off
  when saved): `lally2010-habit-formation.pdf`, `michie2009-metaregression.pdf` and
  `locke2002-goal-setting.pdf`. The first two cannot be opened by `pdftotext` at all. Three have no
  text layer (scans): `fogg2009-behavior-model.pdf`, `locke2002-goal-setting.pdf` and
  `gollwitzer2006-implementation-intentions.pdf`. They should be downloaded again from the DOI or
  the open repository copy. Five entries have no PDF, as their notes say: radtke2022detox,
  hunt2018fomo, verduyn2017sns, exelmans2016bedtime and parry2021accuracy.

## Table 1. References

Status key: **verified** (registry and Crossref match the `.bib` entry), **mismatch** (the paper
is real but the `.bib` entry has wrong details), **no DOI in bib** (the paper has a DOI that the
entry leaves out).

| Key | Citation as registered | DOI | Status | Notes |
|---|---|---|---|---|
| nguyen2025feeds | Nguyen, L., Walters, J., Paul, S., Monreal Ijurco, S., Rainey, G. E., Parekh, N., Blair, G., Darrah, M. (2025). Feeds, feelings, and focus: A systematic review and meta-analysis examining the cognitive and mental health correlates of short-form video use. *Psychological Bulletin*, 151(9), 1125-1146. | [10.1037/bul0000498](https://doi.org/10.1037/bul0000498) | mismatch | Wrong given names: Jarred should be Jared, Sheila should be Shay, Grace E. should be Georgia E., Nyara should be Nupur, Graeme should be Gabriel, Mark should be Miranda. The PDF title page agrees with Crossref. 71 studies, N = 98,299 confirmed. |
| chiossi2023shortform | Chiossi, F., Haliburton, L., Ou, C., Butz, A. M., Schmidt, A. (2023). Short-Form Videos Degrade Our Capacity to Retain Intentions: Effect of Context Switching On Prospective Memory. *Proceedings of the 2023 CHI Conference on Human Factors in Computing Systems*, 1-15. ACM. | [10.1145/3544548.3580778](https://doi.org/10.1145/3544548.3580778) | verified | Already in `docs/RESEARCH.md`. |
| radtke2022detox | Radtke, T., Apel, T., Schenkel, K., Keller, J., von Lindern, E. (2022). Digital detox: An effective solution in the smartphone era? A systematic literature review. *Mobile Media & Communication*, 10(2), 190-215. | [10.1177/20501579211028647](https://doi.org/10.1177/20501579211028647) | mismatch | Wrong given names: Katrin should be Konstantin, Elisabeth should be Eike. Online first 2021-07-15, issue 2022 (2022 is fine). Abstract confirms k = 21 studies, N = 3,625, 12 RCTs. |
| orben2019wellbeing | Orben, A., Przybylski, A. K. (2019). The association between adolescent well-being and digital technology use. *Nature Human Behaviour*, 3(2), 173-182. | [10.1038/s41562-018-0506-1](https://doi.org/10.1038/s41562-018-0506-1) | verified | Issue 2 missing from `.bib` (minor). N = 355,358 confirmed. |
| hunt2018fomo | Hunt, M. G., Marx, R., Lipson, C., Young, J. (2018). No More FOMO: Limiting Social Media Decreases Loneliness and Depression. *Journal of Social and Clinical Psychology*, 37(10), 751-768. | [10.1521/jscp.2018.37.10.751](https://doi.org/10.1521/jscp.2018.37.10.751) | mismatch | Wrong given name: Jed should be Jordyn. N = 143 confirmed. |
| verduyn2017sns | Verduyn, P., Ybarra, O., Résibois, M., Jonides, J., Kross, E. (2017). Do Social Network Sites Enhance or Undermine Subjective Well-Being? A Critical Review. *Social Issues and Policy Review*, 11(1), 274-302. | [10.1111/sipr.12033](https://doi.org/10.1111/sipr.12033) | verified | |
| tang2026sfv | Tang, D., Zhang, X., Gou, P., Feng, J., Hu, R., Sum, K. R. (2026). Association Between Short-Form Video Use and Mental Health: Systematic Review and Meta-Analysis. *Journal of Medical Internet Research*, 28, e82503. | [10.2196/82503](https://doi.org/10.2196/82503) | mismatch | Paper exists exactly as cited (title, venue, volume, article number, 2026). Wrong given names: Xiaolu should be Xin, Peng should be Pengpeng, Jing should be Jie, Rong should be Rui, Kwok Wai should be Kim-wai Raymond. 58 studies, N = 96,676 confirmed. |
| chen2026scroll | Chen, K. K., Miller, D. S., Nguyen, K. K., Wagner, A. D., Tran, T. T. (2026). The Cost to Scroll: Short-form Video Use and Episodic Memory. *bioRxiv* preprint, posted 2026-10-14. | [10.64898/2026.10.07.757368](https://doi.org/10.64898/2026.10.07.757368) | no DOI in bib | Real preprint; PMC13742517 maps to this DOI (PMID 42999165). Not peer reviewed. Preregistered, N = 502 (398 with TikTok or Instagram use). Add the DOI and `howpublished = {bioRxiv}`. |
| windred2024regularity | Windred, D. P., Burns, A. C., Lane, J. M., Saxena, R., Rutter, M. K., Cain, S. W., Phillips, A. J. K. (2024). Sleep regularity is a stronger predictor of mortality risk than sleep duration: A prospective cohort study. *Sleep*, 47(1), zsad253. | [10.1093/sleep/zsad253](https://doi.org/10.1093/sleep/zsad253) | verified | Only "Mortality" is capitalised differently. Online first 2023-09-21. N = 60,977 confirmed. |
| paluch2022steps | Paluch, A. E., Bajpai, S., Bassett, D. R., Carnethon, M. R., Ekelund, U., Evenson, K. R., Galuska, D. A., and others (2022). Daily steps and all-cause mortality: a meta-analysis of 15 international cohorts. *The Lancet Public Health*, 7(3), e219-e228. | [10.1016/S2468-2667(21)00302-9](https://doi.org/10.1016/S2468-2667(21)00302-9) | verified | 47,471 adults, 3,013 deaths confirmed. |
| ding2025steps | Ding, D., Nguyen, B., Nau, T., Luo, M., del Pozo Cruz, B., Dempsey, P. C., and others (2025). Daily steps and health outcomes in adults: a systematic review and dose-response meta-analysis. *The Lancet Public Health*, 10(8), e668-e681. | [10.1016/S2468-2667(25)00164-1](https://doi.org/10.1016/S2468-2667(25)00164-1) | mismatch | Wrong given names: "Thi loan" should be Tracy (Nau), Mengyao should be Mengyun (Luo). |
| bull2020who | Bull, F. C., Al-Ansari, S. S., Biddle, S., Borodulin, K., Buman, M. P., Cardon, G., and others (2020). World Health Organization 2020 guidelines on physical activity and sedentary behaviour. *British Journal of Sports Medicine*, 54(24), 1451-1462. | [10.1136/bjsports-2020-102955](https://doi.org/10.1136/bjsports-2020-102955) | mismatch | Wrong given names: Saad S. should be Salih S. (Al-Ansari), Katia should be Katja (Borodulin). |
| exelmans2016bedtime | Exelmans, L., Van den Bulck, J. (2016). Bedtime mobile phone use and sleep in adults. *Social Science & Medicine*, 148, 93-101. | [10.1016/j.socscimed.2015.11.037](https://doi.org/10.1016/j.socscimed.2015.11.037) | verified | PMID 26688552. N = 844, ages 18-94, cross-sectional. |
| hartstein2024screens | Hartstein, L. E., Mathew, G. M., Reichenberger, D. A., Rodriguez, I., Allen, N., Chang, A.-M., and others (2024). The impact of screen use on sleep health across the lifespan: A National Sleep Foundation consensus statement. *Sleep Health*, 10(4), 373-384. | [10.1016/j.sleh.2024.05.001](https://doi.org/10.1016/j.sleh.2024.05.001) | mismatch | Wrong given name: Laura E. should be Lauren E. Second author is Mathew, G. M., not Reichenberger (third). Volume 10(4), pages 373-384 missing. 16-person panel, modified Delphi RAND/UCLA method confirmed. |
| watson2015sleep | Watson, N. F., Badr, M. S., Belenky, G., and others (2015). Recommended Amount of Sleep for a Healthy Adult: A Joint Consensus Statement of the American Academy of Sleep Medicine and Sleep Research Society. *Sleep*, 38(6), 843-844. | [10.5665/sleep.4716](https://doi.org/10.5665/sleep.4716) | verified | Crossref has no volume or pages; PubMed 26039963 gives 38(6), 843-4. Crossref gives Gregory (not Greg) Belenky, minor. |
| ekers2014ba | Ekers, D., Webster, L., Van Straten, A., Cuijpers, P., Richards, D., Gilbody, S. (2014). Behavioural Activation for Depression; An Update of Meta-Analysis of Effectiveness and Sub Group Analysis. *PLoS ONE*, 9(6), e100100. | [10.1371/journal.pone.0100100](https://doi.org/10.1371/journal.pone.0100100) | verified | 26 RCTs, 1,524 participants confirmed (PubMed 24936656). |
| dunstan2012sitting | Dunstan, D. W., Kingwell, B. A., Larsen, R., Healy, G. N., Cerin, E., Hamilton, M. T., and others (2012). Breaking Up Prolonged Sitting Reduces Postprandial Glucose and Insulin Responses. *Diabetes Care*, 35(5), 976-983. | [10.2337/dc11-1931](https://doi.org/10.2337/dc11-1931) | mismatch | Wrong given names: Bethany A. should be Bronwyn A. (Kingwell), Reed should be Robyn (Larsen). N = 19 overweight or obese adults aged 45-65 confirmed. |
| phillips2017sri | Phillips, A. J. K., Clerx, W. M., O'Brien, C. S., Sano, A., Barger, L. K., Picard, R. W., Lockley, S. W., Klerman, E. B., Czeisler, C. A. (2017). Irregular sleep/wake patterns are associated with poorer academic performance and delayed circadian and sleep/wake timing. *Scientific Reports*, 7, 3216. | [10.1038/s41598-017-03171-4](https://doi.org/10.1038/s41598-017-03171-4) | mismatch | Wrong given name: Claire S. should be Conor S. (O'Brien). N = 61 confirmed. |
| michie2011wheel | Michie, S., van Stralen, M. M., West, R. (2011). The behaviour change wheel: A new method for characterising and designing behaviour change interventions. *Implementation Science*, 6, 42. | [10.1186/1748-5908-6-42](https://doi.org/10.1186/1748-5908-6-42) | verified | |
| gollwitzer2006intentions | Gollwitzer, P. M., Sheeran, P. (2006). Implementation Intentions and Goal Achievement: A Meta-analysis of Effects and Processes. In *Advances in Experimental Social Psychology* (Vol. 38, pp. 69-119). Elsevier. | [10.1016/S0065-2601(06)38002-1](https://doi.org/10.1016/S0065-2601(06)38002-1) | verified | Book chapter. 94 tests, d = .65 confirmed on the KOPS repository record (University of Konstanz). PDF is a scan with no text layer. |
| lally2010habits | Lally, P., van Jaarsveld, C. H. M., Potts, H. W. W., Wardle, J. (2010). How are habits formed: Modelling habit formation in the real world. *European Journal of Social Psychology*, 40(6), 998-1009. | [10.1002/ejsp.674](https://doi.org/10.1002/ejsp.674) | verified | Online first 2009-07-16. 96 volunteers, 82 analysed, confirmed from the Crossref abstract. PDF is damaged and cannot be opened. |
| gardner2012habit | Gardner, B., Lally, P., Wardle, J. (2012). Making health habitual: the psychology of 'habit-formation' and general practice. *British Journal of General Practice*, 62(605), 664-666. | [10.3399/bjgp12x659466](https://doi.org/10.3399/bjgp12x659466) | verified | |
| ryan2000sdt | Ryan, R. M., Deci, E. L. (2000). Self-determination theory and the facilitation of intrinsic motivation, social development, and well-being. *American Psychologist*, 55(1), 68-78. | [10.1037/0003-066X.55.1.68](https://doi.org/10.1037/0003-066X.55.1.68) | verified | |
| locke2002goals | Locke, E. A., Latham, G. P. (2002). Building a practically useful theory of goal setting and task motivation: A 35-year odyssey. *American Psychologist*, 57(9), 705-717. | [10.1037/0003-066X.57.9.705](https://doi.org/10.1037/0003-066X.57.9.705) | verified | PDF is damaged and is a scan with no text layer. |
| michie2009techniques | Michie, S., Abraham, C., Whittington, C., McAteer, J., Gupta, S. (2009). Effective techniques in healthy eating and physical activity interventions: A meta-regression. *Health Psychology*, 28(6), 690-701. | [10.1037/a0016136](https://doi.org/10.1037/a0016136) | mismatch | Wrong given name: Suzy should be Sunjai (Gupta). 122 evaluations, N = 44,747 confirmed (PubMed 19916637). PDF is damaged and cannot be opened. |
| johnson2016gamification | Johnson, D., Deterding, S., Kuhn, K.-A., Staneva, A., Stoyanov, S., Hides, L. (2016). Gamification for health and wellbeing: A systematic review of the literature. *Internet Interventions*, 6, 89-106. | [10.1016/j.invent.2016.10.002](https://doi.org/10.1016/j.invent.2016.10.002) | mismatch | Wrong given name: Amy should be Aleksandra (Staneva). 19 papers confirmed (PubMed 30135818). |
| ingalls2026streaks | Ingalls, E. E., Larade, N., Ozakinci, G., Tymowski-Gionet, G., Fleig, L., Dombrowski, S. U. (2026). The dark side of streaking: Examining the backfire potential of run streaking in recreational runners who broke a long-term streak. *PLOS One*, 21(5), e0317254. | [10.1371/journal.pone.0317254](https://doi.org/10.1371/journal.pone.0317254) | verified | Exists exactly as cited, published 2026-05-22. 17 runners, qualitative interviews. |
| fogg2009model | Fogg, B. J. (2009). A behavior model for persuasive design. *Proceedings of the 4th International Conference on Persuasive Technology*, 1-7. ACM. | [10.1145/1541948.1541999](https://doi.org/10.1145/1541948.1541999) | verified | Conceptual model, not an empirical study. PDF is a scan with no text layer. |
| parry2021accuracy | Parry, D. A., Davidson, B. I., Sewall, C. J. R., Fisher, J. T., Mieczkowski, H., Quintana, D. S. (2021). A systematic review and meta-analysis of discrepancies between logged and self-reported digital media use. *Nature Human Behaviour*, 5(11), 1535-1547. | [10.1038/s41562-021-01117-5](https://doi.org/10.1038/s41562-021-01117-5) | mismatch | Wrong title: "objective" should be "logged". Wrong given names: David A. should be Douglas A., Blake I. should be Brittany I., Daniel J. S. should be Craig J. R. (Sewall), Hanna should be Hannah, David S. should be Daniel S. (Quintana). PubMed 34002052. |

## Table 2. Claims in the planner rules

Verdict key: **supported** (the paper says this), **overstated** (the paper says something
narrower or weaker), **not supported** (the cited paper does not say this, or says otherwise),
**no source** (no paper is given or none of ours covers it; fine as a product decision only if it
is labelled one).

`gl` = `supabase/functions/generate-plan/guidelines.ts`, `pg` = `research/planning-guidelines.md`.

### Screen time

| Claim | Where | Rests on | Verdict | What the paper says |
|---|---|---|---|---|
| Total daily screen time is a weak wellbeing signal; at most 0.4% of variance. | gl, pg G1 | Orben 2019 | supported | "at most 0.4% of the variation in well-being". Caveat: adolescents (mostly 12 to 18), while the planner serves adults. |
| Heavy short-form video use is "the strongest" wellbeing signal; SFV minutes are "the highest-signal screen number". | gl, pg G1 | Nguyen 2025 | overstated | Nguyen reports associations with SFV use only; it does not compare SFV with total screen time or other measures. For mental health the mean effect is weak (r = -.21); the moderate effects are for cognition (r = -.34, from 14 studies). Correlational. |
| Heavy SFV use is linked with weaker attention and self-control (attention r = -.38, inhibitory control r = -.41). | gl, pg G1 | Nguyen 2025 | supported | "attention (r = -.38) and inhibitory control (r = -.41) yielding the strongest associations". Caveat: across levels of use, not specifically "in heavy users"; mostly cross-sectional. |
| Losing control matters more than raw minutes. | gl | Tang 2026; Nguyen 2025 | supported | Tang: problematic use showed robust associations, while routine use (time spent or frequency) findings "were less consistent and showed smaller effect sizes". Nguyen: SFV addiction had a moderate association with mental health, usage and duration only weak ones. |
| Cut screen targets by about 10 to 20 percent a week from the user's own average. | gl, pg G1 | none | no source | No reviewed paper tests a reduction rate. pg presents it as evidence without the [product decision] tag. |
| No universal safe threshold exists for short-video minutes. | gl, pg G2 | none directly | no source | None of the reviewed meta-analyses (Nguyen, Tang) reports a threshold, so the statement is consistent with them, but no paper states it. Hunt 2018 tested a cap of about 30 min a day for social media in general (not SFV), so avoid saying no study has tested a limit. |
| With comparison tone or low uplifting share, prefer substitution over reduction (Verduyn 2017; Tang 2026 loneliness r = 0.33, boredom r = 0.42). | pg G1 | Verduyn 2017; Tang 2026 | overstated | The numbers are right (Tang: "loneliness (r=0.33 ...) and boredom (r=0.42 ...)"). Verduyn finds passive use negatively and active use positively related to wellbeing, "with the former relationship being more robust". Neither paper tests substituting one activity for another; the rule is an inference from them. |
| Fragmentation (many opens per hour) calls for a stopping-point intervention. | pg G1 | none | no source | Product decision; label it. |
| Brainrot limit: 10 minutes is the one episode length experimentally tied to a measurable harm. | pg G2 | Chiossi 2023 | supported | 10 minutes of TikTok lowered prospective memory accuracy (80.00% to 49.02%) in 60 participants; Twitter, YouTube and rest did not. Caveat: it is the only length tested, in a lab, for TikTok. Say "drop in prospective memory" rather than "harm". |
| Ladder cut-offs (10 min/day, 30 min/day, box opened twice in 14 days, limits 5 to 8, 15, 20). | pg G2 | none | no source | Product decisions; label them. |

### Sleep

| Claim | Where | Rests on | Verdict | What the paper says |
|---|---|---|---|---|
| Sleep regularity predicts more than duration. | gl, pg G3 | Windred 2024 | supported | "Sleep regularity was a stronger predictor of all-cause mortality than sleep duration" (N = 60,977, UK Biobank). Caveat: mortality, observational. |
| Irregular sleepers have delayed circadian timing. | pg G3 | Phillips 2017 | supported | Melatonin onset "occurred later" in irregular vs regular sleepers; 61 undergraduates. |
| Anchor the wake time. | gl | none | no source | None of our papers tests anchoring the wake time. Clinical convention; drop the evidence framing or find a source. |
| Bedtime spread 75 min or more means focus on consistency; under 45 min means protect it. | pg G3 | none | no source | Product decision; label it. |
| Adults need 7 or more hours most nights. | gl, pg G3 | Watson 2015 | supported | "Adults should sleep 7 or more hours per night on a regular basis". |
| Phone use in bed after lights out is the target, not general evening use. | gl, pg G3 | Exelmans 2016 | overstated | Calls and texts "after lights out significantly predicted" worse sleep quality scores, and bedtime phone use predicted later rise time, higher insomnia scores and more fatigue (N = 844, cross-sectional). The study did not compare in-bed use with general evening use, so "not general evening use" is not shown. Kheirinejad 2022 (already verified in `docs/RESEARCH.md`) is direct support for in-bed use. |
| Never mention blue light: evidence that screen light harms adult sleep is not established. | gl, pg G3 | Hartstein 2024 | supported | The panel "did not reach consensus on whether the light of presleep screen use impairs sleep health" for adults (nor for children or adolescents). Caveat: the panel also did not reach consensus that screen use in general, or its content, harms adult sleep; no consensus is not proof of no effect. |
| Environment restructuring (charge the phone outside the bedroom) is "endorsed by NSF consensus" and "the highest-value concrete action". | pg G3, G5 table | Hartstein 2024 | overstated | The consensus is general: "behavioral strategies and interventions can reduce potentially negative effects of screen use on sleep health". It does not name charging outside the bedroom or rank actions. |

### Movement

| Claim | Where | Rests on | Verdict | What the paper says |
|---|---|---|---|---|
| "Benefits begin around 4,000 steps a day." | gl | Ding 2025 | overstated | Benefits do not begin at 4,000. Compared with 2,000 steps, risk was already lower at 3,000 (all-cause mortality HR 0.77). "4000 steps per day compared with 2000 steps per day was associated with ... a 36% lower risk in all-cause mortality". |
| For under 3,000, a first target of 4,000 to 5,000 ("benefits already substantial by about 4k"). | pg G4 | Ding 2025 | supported | Same 36% figure. The target bands themselves are product decisions. |
| Most gains level off by 7,000 to 10,000. | gl | Paluch 2022; Ding 2025 | supported | Paluch: mortality risk fell "until 6000-8000 steps per day" in adults 60 and over and "until 8000-10 000" in younger adults. Ding: inflection points around 5,000 to 7,000; risk "plateaued for some outcomes" beyond 7,000. Better: "around 6,000 to 10,000 depending on age". |
| Moving from 2,500 to 4,000 gains the most. | gl | Ding 2025 (implied) | overstated | The curves are steepest at low step counts, but no paper gives a 2,500 to 4,000 figure. This is an invented specific. |
| 6,000 to 8,000 plateau for 60+; 10,000+ is past the plateau. | pg G4 | Paluch 2022 | supported | As above. |
| Some activity is always better than none. | gl, pg G4 | Bull 2020 (WHO) | supported | "some physical activity is better than none". Drop "always". |
| During a long sitting block, a 2 minute light walk break is enough. | gl, pg G4 | Dunstan 2012 | overstated | The study used 2-minute light walking bouts every 20 minutes over 5 hours, in 19 overweight or obese adults aged 45 to 65, and measured post-meal glucose and insulin. It does not show that one 2-minute break is "enough". pg's "light intensity suffices" is supported (light and moderate bouts worked about equally). |

### Behaviour change methods and difficulty

| Claim | Where | Rests on | Verdict | What the paper says |
|---|---|---|---|---|
| Implementation intentions have the strongest evidence; "strongest single technique (d = 0.65)". | gl, pg G5 | Gollwitzer 2006 | overstated | The d is right: "94 independent tests ... medium-to-large magnitude (d = .65)". But no paper here compares techniques head to head, and pg sets this d next to Michie's 0.42, which comes from a different meta-analysis with different outcomes. Say "well supported". Search results also mention a later, larger meta-analysis by the same group with smaller bias-corrected effects; that paper was not verified here and should be checked before keeping any "strongest" wording. |
| Self-monitoring explains the most heterogeneity; self-monitoring plus control-theory techniques d about 0.42. | pg G5 | Michie 2009 | supported | "self-monitoring explained the greatest amount of among-study heterogeneity (13%)"; combined with control-theory techniques, "0.42 vs. 0.26". Caveat: healthy eating and physical activity in adults. |
| Cue consistency drives automaticity (habit stacking). | pg G5 | Lally 2010 | supported | "Performing the behaviour more consistently was associated with better model fit"; automaticity rises "with repetition of a behaviour in a consistent context". "Habit stacking" is not Lally's term. |
| Environment restructuring is a COM-B opportunity lever. | pg G5 | Michie 2011 | supported | Environmental restructuring is one of the wheel's intervention functions around the COM-B hub. |
| Difficulty must match commitment. | pg G5, G6 | Locke & Latham 2002 | supported | The paper lists commitment among the moderators of goal effects (abstract: "moderators of goal effects"). Exact wording not checked: the local PDF is a damaged scan. |
| Reward is small and comes after the action. | gl, pg G5 | Fogg 2009; Ryan & Deci 2000 | no source | Neither paper sets reward size or timing. Fogg's model is motivation, ability and a trigger; SDT warns against controlling rewards. Label as a product decision. |
| Confidence 1 to 2 means every action is 10 minutes or less (Fogg: simplify). | pg G5 | Fogg 2009 | overstated | Fogg's model supports simplifying when ability is low; the 10-minute cut-off is not in the paper. Fogg is a design model, not an empirical test. |
| Autonomy, relatedness, no pressure. | gl, pg G5, G8 | Ryan & Deci 2000 | supported | Competence, autonomy and relatedness, "when satisfied yield enhanced self-motivation and mental health". |
| Stage mapping (precontemplation to maintenance). | pg G5 | none | no source | The stages model is not in `references.bib`. Add a verified source or label it. |
| Habits take about two months; a missed day is normal. | gl, pg G6, G8 | Lally 2010; Gardner 2012 | supported | Gardner: automaticity plateaued "after an average of 66 days". Lally: "Missing one opportunity to perform the behaviour did not materially affect the habit formation process". Caveat: the range was 18 to 254 days, so "about two months" is an average, not a rule. pg's "harmless" is slightly stronger than "did not materially affect". |
| Met target means about 10% harder, missed means about 10% easier, badly missed means 25% easier (Fogg: lower the bar proportionally). | pg G6 | Fogg 2009 | not supported | Fogg gives no percentages and no proportional rule. The 10%, 25%, 1.5x and 0.5x numbers are product decisions and must not cite Fogg. |
| Disengaged means no completed plan day in the last 2 recorded days. | pg G6 | none | no source | Product decision. |

### Tone and engagement

| Claim | Where | Rests on | Verdict | What the paper says |
|---|---|---|---|---|
| Never leaderboard framing (Johnson 2016). | pg G8 | Johnson 2016 | not supported | Johnson reviews 19 papers, several of which used leaderboards, and finds 59% positive and 41% mixed effects. It does not show leaderboards harm. Base the rule on SDT or label it a product decision. |
| Keep streaks forgiving: streak loss can bring grief (Ingalls 2026). | pg G8 | Ingalls 2026 | supported | Some runners described "a 'grieving process'" after a long streak ended, stronger with high streak attachment. Caveat: 17 runners with streaks of 100+ days, qualitative; the authors call the backfire potential "small". |
| No "detox" abstinence challenges. | pg G8 | Radtke 2022 (not named in pg) | supported | Effects of digital detox "varied across studies"; "some studies found positive intervention effects, whereas others found no effect or even negative consequences". Name the source in pg. |
| Never moral panic (Orben 2019). | pg G8 | Orben 2019 | supported | Same small effect as above. |

## Fixes to `references.bib` (not edited here)

Replace the given names as listed in Table 1, change "objective" to "logged" in parry2021accuracy,
reorder the Hartstein authors and add `volume = {10}, number = {4}, pages = {373--384}`, add
`doi = {10.64898/2026.10.07.757368}` to chen2026scroll, and add `number = {2}` to orben2019wellbeing.
Download the Lally, Michie 2009 and Locke PDFs again, and the Fogg and Gollwitzer ones if a text
copy is wanted.
