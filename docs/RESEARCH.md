# Research behind Sukoon

Every study the app cites, checked against the DOI registry (doi.org) and Crossref on
2026-11-14. Titles, authors, venues and DOIs are exactly as registered. The same list lives in
code in `src/research/references.ts`, and the app links to each paper through its DOI.

**Rules for the team**
- Never add a claim without a verified entry here and in `references.ts`. Never cite from memory.
- Keep in-app wording inside what the study found. Note the gap when we apply a finding to a new
  setting (for example, cravings research applied to the urge to keep scrolling).
- No "brain training" claims. Claims that games raise general cognition do not hold up; the US
  Federal Trade Commission fined Lumosity in 2016 for making them. Breaks are framed as short
  breaks after scrolling.

## The brainrot limit and check-in box

| Study | DOI | What it found | Where Sukoon uses it |
|---|---|---|---|
| Chiossi, F., Haliburton, L., Ou, C., Butz, A., Schmidt, A. (2023). *Short-Form Videos Degrade Our Capacity to Retain Intentions: Effect of Context Switching On Prospective Memory.* Proceedings of CHI 2023. | [10.1145/3544548.3580778](https://doi.org/10.1145/3544548.3580778) | 60 participants. After a 10-minute TikTok break, accuracy on a planned-task (prospective memory) task fell from 80.00% to 49.02%. Twitter, YouTube and rest did not show the same drop. | The default 10-minute brainrot limit per session, the check-in box text, Insights "Why this limit". |
| Nguyen, L., Walters, J., Paul, S., Monreal Ijurco, S., Rainey, G. E., Parekh, N., Blair, G., Darrah, M. (2025). *Feeds, feelings, and focus: A systematic review and meta-analysis examining the cognitive and mental health correlates of short-form video use.* Psychological Bulletin, 151(9), 1125-1146. | [10.1037/bul0000498](https://doi.org/10.1037/bul0000498) | 71 studies (98,299 participants). Heavier short-video use was associated with poorer cognition (r = -0.34), strongest for attention (r = -0.38) and inhibitory control (r = -0.41). Mostly cross-sectional: association, not proof of cause. | "A review of 71 studies links heavy short-video use with weaker attention." |

## Breaks (mini-games)

| Break | Study | DOI | What it found | Caveat |
|---|---|---|---|---|
| Oasis Blocks | Skorka-Brown, J., Andrade, J., May, J. (2014). *Playing 'Tetris' reduces the strength, frequency and vividness of naturally occurring cravings.* Appetite, 76, 161-165. | [10.1016/j.appet.2014.01.073](https://doi.org/10.1016/j.appet.2014.01.073) | Three minutes of Tetris lowered craving strength and vividness compared with waiting. | Food and drink cravings, lab setting. |
| Oasis Blocks | Skorka-Brown, J., Andrade, J., Whalley, B., May, J. (2015). *Playing Tetris decreases drug and other cravings in real world settings.* Addictive Behaviors, 51, 165-170. | [10.1016/j.addbeh.2015.07.020](https://doi.org/10.1016/j.addbeh.2015.07.020) | In daily life, three minutes of Tetris lowered craving strength by about 14 percentage points. | 31 participants. Neither study measured the urge to scroll, and Oasis Blocks is an original puzzle, not Tetris: the same idea (a short visuospatial task), not a replication. |
| Breathe with Suki | Fincham, G. W., Strauss, C., Montero-Marin, J., Cavanagh, K. (2023). *Effect of breathwork on stress and mental health: A meta-analysis of randomised-controlled trials.* Scientific Reports, 13, 432. | [10.1038/s41598-022-27247-y](https://doi.org/10.1038/s41598-022-27247-y) | 12 randomised trials (785 adults): breathwork was linked to lower self-reported stress, anxiety and depression than control conditions. | Breathwork in general, not one pace. Small trials. |
| Breathe with Suki | Shao, R., Man, I. S. C., Lee, T. M. C. (2024). *The Effect of Slow-Paced Breathing on Cardiovascular and Emotion Functions: A Meta-Analysis and Systematic Review.* Mindfulness, 15, 1-18. | [10.1007/s12671-023-02294-2](https://doi.org/10.1007/s12671-023-02294-2) | Slow-paced breathing had a modest effect in reducing negative emotions. | Modest effect, varied trials. |
| Breathe with Suki | Laborde, S., Allen, M. S., Borges, U., and others (2022). *Effects of voluntary slow breathing on heart rate and heart rate variability: A systematic review and a meta-analysis.* Neuroscience and Biobehavioral Reviews, 138, 104711. | [10.1016/j.neubiorev.2022.104711](https://doi.org/10.1016/j.neubiorev.2022.104711) | Voluntary slow breathing raised heart rate variability (a marker of the body's calming response). | Physiology, not wellbeing outcomes. Six breaths a minute (4 s in, 6 s out) is a common slow pace in this research, which is why Sukoon uses it. |
| Stretch break | Albulescu, P., Macsinga, I., Rusu, A., Sulea, C., Bodnaru, A., Tulbure, B. T. (2022). *"Give me a break!" A systematic review and meta-analysis on the efficacy of micro-breaks for increasing well-being and performance.* PLOS ONE, 17(8), e0272460. | [10.1371/journal.pone.0272460](https://doi.org/10.1371/journal.pone.0272460) | 22 study samples (2,335 people): breaks of ten minutes or less raised vigour (d = 0.36) and lowered fatigue (d = 0.35). | Small effects; no reliable boost to demanding task performance. |
| Find Suki | Berman, M. G., Jonides, J., Kaplan, S. (2008). *The Cognitive Benefits of Interacting With Nature.* Psychological Science, 19(12), 1207-1212. | [10.1111/j.1467-9280.2008.02225.x](https://doi.org/10.1111/j.1467-9280.2008.02225.x) | A nature walk, and to a lesser degree looking at nature photos, improved directed attention compared with urban settings. | Real photos and walks; an illustrated scene is a lighter version of the same idea. |

## In-bed scrolling

| Study | DOI | What it found | Where Sukoon uses it |
|---|---|---|---|
| Kheirinejad, S., Visuri, A., Ferreira, D., Hosio, S. (2022). *"Leave your smartphone out of bed": quantitative analysis of smartphone use effect on sleep quality.* Personal and Ubiquitous Computing, 27(2), 447-466. | [10.1007/s00779-022-01694-w](https://doi.org/10.1007/s00779-022-01694-w) | 75 participants over 4 months (Oura ring for sleep). "Every 5 min you spend on your smartphone while in bed, your sleep is delayed by 4 min"; "every 10 min of smartphone use in bed causes the awake time to increase by 9 min". Entertainment and game apps in bed were linked to worse sleep; social media and messaging were not. | The in-bed check-in (10 minutes) and the in-bed estimate on Insights. Caveats: "in bed" was detected by the ring, not the phone (Sukoon estimates it from the phone's rotation sensor); the direction of cause is not known; there is no multiplier in the paper, so none is used. |

