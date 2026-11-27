/**
 * What Lumi may say about the science: a hand-written library built from research/evidence-map.md,
 * research/notes/*.md and research/VERIFICATION.md, for verified sources only. Every source is in
 * src/research/references.ts or has a DOI that VERIFICATION.md resolved on doi.org and checked
 * against Crossref (status "verified", or "mismatch" where only the given names in
 * references.bib were wrong; the paper and DOI are real, and the citations here are as
 * registered). Findings stay inside what VERIFICATION.md says the paper supports.
 *
 * Writing rules (tested in __tests__/research.test.ts):
 * - Plain words, one sentence. Correlational findings say "linked with" or "went with", never
 *   "causes". No "brain training". No em dashes.
 * - Every entry names its strength and one caveat, and which part of Vera it explains.
 * - "myth" entries correct a popular claim the research does not back.
 *
 * Left out on purpose: Chen and others 2026 (bioRxiv preprint, not peer reviewed, "background
 * only" in docs/RESEARCH.md), Hunt and others 2018 (notes say its numbers need checking against
 * the paywalled paper before use in copy), Arouch and others 2025 (preprint, not verified).
 */
import { BREAKS } from '../../breaks/catalog';
import { config } from '../../config';
import { BRAINROT_LIMIT_MAX, BRAINROT_LIMIT_MIN } from '../../plan/brainrot';
import { IN_BED_DEFAULT_MIN } from '../../plan/limits';
import { REFERENCES, type ReferenceId } from '../../research/references';
import { FREEZE_EVERY, MAX_FREEZES, REPAIR_WINDOW_DAYS } from '../../streak/streakEngine';

export type Strength = 'strong' | 'moderate' | 'emerging' | 'correlational' | 'unsupported';

/** How Lumi should say each strength, in plain words. */
export const STRENGTH_WORDS: Record<Strength, string> = {
  strong: 'Strong evidence: many studies or a large, careful one agree.',
  moderate: 'Moderate evidence: good studies, but few, small or narrow.',
  emerging: 'Early evidence: one small or new study, or a model not yet tested.',
  correlational: 'A link seen in the data, not proof that one thing leads to the other.',
  unsupported: 'Not supported: the research does not back this claim.',
};

export const RESEARCH_TOPICS = [
  // Kept from the first version of get_research, so older prompts still work.
  'short_video_attention',
  'sleep_phone',
  'breaks',
  'cravings',
  'breathing',
  'micro_breaks',
  'nature_attention',
  // Added with this library.
  'brainrot_limit',
  'memory',
  'mental_health',
  'screen_time',
  'problematic_use',
  'detox',
  'passive_use',
  'measurement',
  'blue_light',
  'sleep_regularity',
  'sleep_duration',
  'steps',
  'activity',
  'sitting',
  'habits',
  'streaks',
  'planning',
  'motivation',
  'self_monitoring',
  'goals',
  'mood',
] as const;
export type ResearchTopic = (typeof RESEARCH_TOPICS)[number];

export type ResearchSource = {
  /** references.ts id when the app already cites it, else a key like references.bib's. */
  id: string;
  /** "Nguyen and others, Psychological Bulletin 2025". */
  short: string;
  year: number;
  doi: string;
};

export type ResearchEntry = {
  id: string;
  topics: readonly ResearchTopic[];
  keywords: readonly string[];
  phrases: readonly string[];
  /** The popular claim this entry corrects, if it is a myth entry. */
  myth?: string;
  /** One plain sentence, inside what the study found. */
  finding: string;
  strength: Strength;
  /** The one limit Lumi should mention. */
  caveat: string;
  /** First is the main source (its link goes on the card). */
  sources: readonly ResearchSource[];
  /** Which part of Vera this explains. */
  feature: string;
};

export const doiLink = (doi: string) => `https://doi.org/${doi}`;

const ref = (id: ReferenceId): ResearchSource => {
  const r = REFERENCES[id];
  return { id, short: r.cite, year: r.year, doi: r.doi };
};

/**
 * Verified in research/VERIFICATION.md (Table 1) and listed in docs/RESEARCH.md, "Planner
 * research", but not cited in the app's own screens, so not in references.ts.
 */
export const EXTRA_SOURCES = {
  orben2019: { id: 'orben2019', short: 'Orben and Przybylski, Nature Human Behaviour 2019', year: 2019, doi: '10.1038/s41562-018-0506-1' },
  tang2026: { id: 'tang2026', short: 'Tang and others, Journal of Medical Internet Research 2026', year: 2026, doi: '10.2196/82503' },
  verduyn2017: { id: 'verduyn2017', short: 'Verduyn and others, Social Issues and Policy Review 2017', year: 2017, doi: '10.1111/sipr.12033' },
  radtke2022: { id: 'radtke2022', short: 'Radtke and others, Mobile Media and Communication 2022', year: 2022, doi: '10.1177/20501579211028647' },
  parry2021: { id: 'parry2021', short: 'Parry and others, Nature Human Behaviour 2021', year: 2021, doi: '10.1038/s41562-021-01117-5' },
  windred2024: { id: 'windred2024', short: 'Windred and others, Sleep 2024', year: 2024, doi: '10.1093/sleep/zsad253' },
  phillips2017: { id: 'phillips2017', short: 'Phillips and others, Scientific Reports 2017', year: 2017, doi: '10.1038/s41598-017-03171-4' },
  watson2015: { id: 'watson2015', short: 'Watson and others, Sleep 2015', year: 2015, doi: '10.5665/sleep.4716' },
  exelmans2016: { id: 'exelmans2016', short: 'Exelmans and Van den Bulck, Social Science and Medicine 2016', year: 2016, doi: '10.1016/j.socscimed.2015.11.037' },
  hartstein2024: { id: 'hartstein2024', short: 'Hartstein and others, Sleep Health 2024', year: 2024, doi: '10.1016/j.sleh.2024.05.001' },
  paluch2022: { id: 'paluch2022', short: 'Paluch and others, The Lancet Public Health 2022', year: 2022, doi: '10.1016/S2468-2667(21)00302-9' },
  ding2025: { id: 'ding2025', short: 'Ding and others, The Lancet Public Health 2025', year: 2025, doi: '10.1016/S2468-2667(25)00164-1' },
  bull2020: { id: 'bull2020', short: 'Bull and others, British Journal of Sports Medicine 2020', year: 2020, doi: '10.1136/bjsports-2020-102955' },
  dunstan2012: { id: 'dunstan2012', short: 'Dunstan and others, Diabetes Care 2012', year: 2012, doi: '10.2337/dc11-1931' },
  ekers2014: { id: 'ekers2014', short: 'Ekers and others, PLoS ONE 2014', year: 2014, doi: '10.1371/journal.pone.0100100' },
  gollwitzer2006: { id: 'gollwitzer2006', short: 'Gollwitzer and Sheeran, Advances in Experimental Social Psychology 2006', year: 2006, doi: '10.1016/S0065-2601(06)38002-1' },
  michie2009: { id: 'michie2009', short: 'Michie and others, Health Psychology 2009', year: 2009, doi: '10.1037/a0016136' },
  michie2011: { id: 'michie2011', short: 'Michie and others, Implementation Science 2011', year: 2011, doi: '10.1186/1748-5908-6-42' },
  lally2010: { id: 'lally2010', short: 'Lally and others, European Journal of Social Psychology 2010', year: 2010, doi: '10.1002/ejsp.674' },
  gardner2012: { id: 'gardner2012', short: 'Gardner and others, British Journal of General Practice 2012', year: 2012, doi: '10.3399/bjgp12x659466' },
  ryan2000: { id: 'ryan2000', short: 'Ryan and Deci, American Psychologist 2000', year: 2000, doi: '10.1037/0003-066X.55.1.68' },
  locke2002: { id: 'locke2002', short: 'Locke and Latham, American Psychologist 2002', year: 2002, doi: '10.1037/0003-066X.57.9.705' },
  fogg2009: { id: 'fogg2009', short: 'Fogg, Persuasive Technology 2009', year: 2009, doi: '10.1145/1541948.1541999' },
  johnson2016: { id: 'johnson2016', short: 'Johnson and others, Internet Interventions 2016', year: 2016, doi: '10.1016/j.invent.2016.10.002' },
  ingalls2026: { id: 'ingalls2026', short: 'Ingalls and others, PLOS One 2026', year: 2026, doi: '10.1371/journal.pone.0317254' },
} as const satisfies Record<string, ResearchSource>;

const x = EXTRA_SOURCES;

/**
 * The finding lines the app already shows (src/i18n/en.ts, Insights), so Lumi never words a
 * study differently from the app. Tests check they still match en.ts.
 */
export const APP_FINDINGS: Partial<Record<ReferenceId, string>> = {
  chiossi2023:
    'In a study of 60 adults, 10 minutes of TikTok lowered how often people remembered a planned task from 80% to 49%.',
  nguyen2025: 'A review of 71 studies links heavy short-video use with weaker attention.',
  kheirinejad2022: 'In one study, every 5 min of phone use in bed went with falling asleep about 4 min later.',
};

const brainrotDefault = config.nudgeThresholds.brainrot;

export const RESEARCH: readonly ResearchEntry[] = [
  // ---------- short videos, attention and the brainrot limit ----------
  {
    id: 'chiossi_10_minutes',
    topics: ['short_video_attention', 'brainrot_limit', 'memory'],
    keywords: ['brainrot', 'brain rot', 'tiktok', 'memory', 'remember', 'forget', 'limit', 'minutes', 'experiment'],
    phrases: ['10 minutes', 'ten minutes', 'why 10', 'why ten', 'brainrot limit', 'prospective memory', 'brainrot real', 'brain rot real', 'planned task'],
    finding: APP_FINDINGS.chiossi2023!,
    strength: 'moderate',
    caveat:
      'One lab experiment, only TikTok and only a 10 minute session; it does not show a safe or unsafe amount per day.',
    sources: [ref('chiossi2023')],
    feature: `Why the brainrot check-in starts at ${brainrotDefault} minutes per session by default: it is the one session length tested in an experiment. Your plan can move it between ${BRAINROT_LIMIT_MIN} and ${BRAINROT_LIMIT_MAX}.`,
  },
  {
    id: 'nguyen_attention',
    topics: ['short_video_attention', 'brainrot_limit'],
    keywords: ['attention', 'focus', 'concentrat', 'self control', 'brainrot', 'brain rot', 'short video', 'reels', 'shorts', 'tiktok', 'scroll', 'hurt', 'bad for'],
    phrases: ['attention span', 'brainrot real', 'brain rot real', 'is brainrot', 'is brain rot', 'hurt my attention', 'ruin my focus', 'my attention'],
    finding:
      'A review of 71 studies with about 98,000 people links heavier short-video use with weaker attention (r = -0.38) and self-control (r = -0.41).',
    strength: 'correlational',
    caveat:
      'Most of the studies measured both at one moment, so it is a link, not proof that videos weaken attention; people with weaker attention may also watch more.',
    sources: [ref('nguyen2025')],
    feature: 'Why Vera counts brainrot minutes and opens a check-in during long brainrot sessions, rather than judging all phone use.',
  },
  {
    id: 'nguyen_mental_health',
    topics: ['mental_health', 'short_video_attention'],
    keywords: ['mental health', 'stress', 'anxiety', 'anxious', 'wellbeing', 'well being', 'mood', 'happy', 'unhappy', 'short video', 'scroll'],
    phrases: ['mental health', 'make me anxious', 'make me sad', 'bad for my mental'],
    finding:
      'The same review found heavier short-video use went with somewhat poorer mental health, such as more stress and anxiety, but this link was weak overall (r = -0.21).',
    strength: 'correlational',
    caveat: 'A weak average link from mostly one-time surveys; it says nothing about any one person.',
    sources: [ref('nguyen2025')],
    feature: 'Why Lumi talks about how scrolling feels to you, and never shames it.',
  },
  {
    id: 'tang_problematic_use',
    topics: ['problematic_use', 'mental_health', 'screen_time'],
    keywords: ['control', 'addict', 'compuls', 'cant stop', 'can not stop', 'cannot stop', 'hooked', 'minutes', 'how much', 'time spent'],
    phrases: ['losing control', 'lose control', 'out of control', 'addicted to', 'cant stop scrolling', 'cannot stop scrolling', 'how much is too much', 'minutes or', 'quality or quantity'],
    finding:
      'A review of 58 studies found that losing control over short-video use was linked with poorer mental health more clearly and consistently than the time spent watching.',
    strength: 'correlational',
    caveat: 'Mostly one-time surveys, and studies measured "losing control" in different ways.',
    sources: [x.tang2026, ref('nguyen2025')],
    feature: 'Why Vera checks in during a session, at the moment scrolling runs on, instead of only counting daily minutes.',
  },
  {
    id: 'tang_boredom_loneliness',
    topics: ['mental_health', 'mood'],
    keywords: ['bored', 'boredom', 'lonely', 'loneliness', 'alone', 'depress'],
    phrases: ['when im bored', 'because im bored', 'feel lonely', 'out of boredom'],
    finding: 'Short-video use was linked with more boredom (r = 0.42) and loneliness (r = 0.33) in a review of 58 studies.',
    strength: 'correlational',
    caveat: 'The direction is unknown: bored or lonely people may simply scroll more.',
    sources: [x.tang2026],
    feature: 'Why your plan may suggest swapping a scroll for something with people or a small real activity.',
  },
  {
    id: 'myth_universal_threshold',
    topics: ['brainrot_limit', 'screen_time'],
    keywords: ['safe', 'threshold', 'too much', 'how many minutes', 'healthy amount', 'recommended', 'normal', 'limit'],
    phrases: ['safe amount', 'is safe', 'safe to watch', 'how much short video', 'how much is too much', 'how much is ok', 'how much is okay', 'how many minutes is', 'safe limit', 'healthy limit', 'scientific limit', 'official limit', 'what is normal'],
    myth: 'There is a known safe number of short-video minutes a day.',
    finding:
      'None of the reviews Vera relies on reports a safe or unsafe number of short-video minutes, so Vera treats limits as personal targets, not safety lines.',
    strength: 'unsupported',
    caveat: 'No paper states that no threshold exists; the reviews simply do not show one.',
    sources: [ref('nguyen2025'), x.tang2026],
    feature: `Why your limits come from your own numbers and you can change them on the Feed tab (the brainrot one from ${BRAINROT_LIMIT_MIN} to ${BRAINROT_LIMIT_MAX} minutes).`,
  },
  {
    id: 'myth_total_screen_time',
    topics: ['screen_time'],
    keywords: ['screen time', 'total', 'hours', 'phone use', 'technology', 'bad for', 'harm'],
    phrases: ['screen time bad', 'is screen time', 'screen time harmful', 'total screen time', 'hours on my phone', 'phones bad', 'screen time ruin'],
    myth: 'Total screen time is what harms wellbeing.',
    finding:
      'Across more than 355,000 teenagers, technology use explained at most 0.4% of the differences in wellbeing, a very small share.',
    strength: 'strong',
    caveat: 'The data were about teenagers and broad technology use, not adults or short videos specifically.',
    sources: [x.orben2019],
    feature: 'Why Vera treats total minutes as one weak signal and looks at brainrot and how in control you feel.',
  },
  {
    id: 'myth_detox',
    topics: ['detox'],
    keywords: ['detox', 'quit', 'abstain', 'delete the app', 'cold turkey', 'break from my phone', 'no phone'],
    phrases: ['digital detox', 'quit social media', 'quit tiktok', 'delete tiktok', 'delete instagram', 'phone detox', 'cold turkey'],
    myth: 'A digital detox reliably makes you feel better.',
    finding:
      'A review of 21 studies found digital detox results varied: some showed benefits, some no effect, and some even negative effects.',
    strength: 'unsupported',
    caveat: 'The studies used very different detoxes and lengths, so the review could not pool them into one answer.',
    sources: [x.radtke2022],
    feature: 'Why Vera suggests small, targeted cuts you choose instead of quitting challenges.',
  },
  {
    id: 'verduyn_passive_active',
    topics: ['passive_use', 'mental_health'],
    keywords: ['passive', 'active', 'comment', 'message', 'friends', 'compare', 'comparison', 'envy', 'jealous', 'social media'],
    phrases: ['passive scrolling', 'just watching', 'mindless scrolling', 'comparing myself', 'compare myself'],
    finding:
      'Passive scrolling was linked with lower wellbeing and active use, like messaging and interacting, with higher wellbeing, and the passive link was the more robust one.',
    strength: 'correlational',
    caveat: 'A review of mostly older social network studies; it did not test swapping one kind of use for the other.',
    sources: [x.verduyn2017],
    feature: 'Why a plan task may suggest messaging a friend instead of a passive scroll.',
  },
  {
    id: 'parry_self_report',
    topics: ['measurement', 'screen_time'],
    keywords: ['estimate', 'guess', 'measure', 'self report', 'accurate', 'track'],
    phrases: ['why does vera measure', 'why measure', 'why not just ask', 'my own estimate', 'how accurate'],
    finding: 'Across 106 comparisons, how much people said they used their phone matched their logged use only moderately.',
    strength: 'strong',
    caveat: 'It compares estimates with logs; it does not say which kind of use matters more.',
    sources: [x.parry2021],
    feature: 'Why Vera counts minutes and videos on the phone instead of asking you to guess.',
  },

  // ---------- sleep ----------
  {
    id: 'kheirinejad_in_bed',
    topics: ['sleep_phone'],
    keywords: ['bed', 'night', 'fall asleep', 'sleep', 'lying', 'awake', 'bedtime'],
    phrases: ['phone in bed', 'scrolling in bed', 'in bed', 'before sleep', 'before bed', 'fall asleep'],
    finding: APP_FINDINGS.kheirinejad2022!,
    strength: 'correlational',
    caveat: 'One study of 75 people; the direction of cause is not known.',
    sources: [ref('kheirinejad2022')],
    feature: `Why the night check-in opens after ${IN_BED_DEFAULT_MIN} minutes of short videos lying down, and the in-bed estimate on Insights.`,
  },
  {
    id: 'exelmans_lights_out',
    topics: ['sleep_phone'],
    keywords: ['bed', 'lights out', 'texting', 'night', 'tired', 'sleep quality', 'phone'],
    phrases: ['after lights out', 'phone at night', 'texting at night', 'phone before sleep'],
    finding:
      'In 844 adults, calls and texts after lights out went with worse sleep quality, and bedtime phone use went with more insomnia symptoms and tiredness.',
    strength: 'correlational',
    caveat: 'One survey at one moment, from before today\'s apps, and the pattern differed in older adults.',
    sources: [x.exelmans2016],
    feature: 'Why Vera focuses on phone use in bed at night, not on evenings in general.',
  },
  {
    id: 'myth_blue_light',
    topics: ['blue_light', 'sleep_phone'],
    keywords: ['blue light', 'night mode', 'night shift', 'filter', 'screen light', 'brightness', 'melatonin', 'glasses'],
    phrases: ['blue light', 'night mode', 'blue light glasses', 'screen light', 'dark mode'],
    myth: 'Blue light from screens is what ruins sleep.',
    finding:
      'A 16-expert National Sleep Foundation panel did not reach agreement that the light from screens harms sleep, at any age.',
    strength: 'unsupported',
    caveat:
      'No agreement is not proof of no effect; the panel also did not agree that screens in general harm adult sleep.',
    sources: [x.hartstein2024],
    feature: 'Why Vera never talks about blue light and looks at what you do in bed and when.',
  },
  {
    id: 'hartstein_strategies',
    topics: ['sleep_phone'],
    keywords: ['help', 'improve', 'strategy', 'tips', 'what can i do', 'charge', 'bedroom'],
    phrases: ['sleep better', 'phone out of the bedroom', 'charge my phone', 'better sleep'],
    finding: 'The same panel agreed that behaviour changes can reduce negative effects of screen use on sleep.',
    strength: 'moderate',
    caveat: 'It is a general expert statement; it does not name or rank particular changes.',
    sources: [x.hartstein2024],
    feature: 'Why sleep tasks in your plan are small, concrete changes to your evening routine.',
  },
  {
    id: 'windred_regularity',
    topics: ['sleep_regularity'],
    keywords: ['regular', 'consistent', 'same time', 'schedule', 'routine', 'bedtime', 'weekend'],
    phrases: ['same bedtime', 'bed at the same time', 'sleep schedule', 'regular sleep', 'consistent bedtime', 'go to bed at the same time', 'sleep regularity'],
    finding:
      'In nearly 61,000 UK adults, a regular sleep schedule was linked with lower risk of death more strongly than sleep length was.',
    strength: 'correlational',
    caveat: 'A large observational study; it cannot show that changing your schedule changes your risk.',
    sources: [x.windred2024],
    feature: 'Why your sleep tasks often aim at a steady bedtime rather than more hours.',
  },
  {
    id: 'phillips_body_clock',
    topics: ['sleep_regularity'],
    keywords: ['irregular', 'body clock', 'circadian', 'melatonin', 'late nights', 'weekend', 'jet lag'],
    phrases: ['body clock', 'social jet lag', 'irregular sleep', 'sleep in on weekends'],
    finding: 'In 61 students, irregular sleepers had a later body clock than regular sleepers.',
    strength: 'moderate',
    caveat: 'A small study of students that measured body clock timing, not health.',
    sources: [x.phillips2017],
    feature: 'Another reason sleep tasks in your plan aim at a steady bedtime.',
  },
  {
    id: 'watson_seven_hours',
    topics: ['sleep_duration'],
    keywords: ['hours', 'enough sleep', 'how much sleep', 'how long should i sleep', 'seven', '7 hours'],
    phrases: ['how much sleep', 'enough sleep', 'how many hours', '7 hours', 'seven hours'],
    finding: 'Sleep experts recommend that adults sleep 7 or more hours a night on a regular basis.',
    strength: 'moderate',
    caveat: 'An expert consensus, not a trial; individual needs vary.',
    sources: [x.watson2015],
    feature: 'The floor your plan uses for sleep when there is no sleep data from Health Connect.',
  },

  // ---------- movement ----------
  {
    id: 'paluch_ding_steps',
    topics: ['steps', 'activity'],
    keywords: ['steps', '10000', '10 000', 'ten thousand', 'walk', 'walking', 'step count'],
    phrases: ['10000 steps', '10 000 steps', 'ten thousand steps', 'how many steps', 'step goal'],
    finding:
      'Across many cohorts, more daily steps were linked with lower risk of death, levelling off around 6,000 to 8,000 steps for people 60 and over and 8,000 to 10,000 for younger adults.',
    strength: 'correlational',
    caveat: 'Observational studies; people who walk more may differ in other ways.',
    sources: [x.paluch2022, x.ding2025],
    feature: 'Why step targets in your plan stop rising past that range.',
  },
  {
    id: 'ding_small_steps',
    topics: ['steps', 'activity'],
    keywords: ['steps', 'few steps', 'start', 'beginner', 'little', 'worth it', 'small'],
    phrases: ['4000 steps', '4 000 steps', 'is it worth', 'only walk a little', 'dont walk much'],
    finding: 'Compared with 2,000 steps a day, 4,000 was linked with 36% lower risk of death and 7,000 with 47% lower.',
    strength: 'correlational',
    caveat: 'Observational data, mostly from high-income countries.',
    sources: [x.ding2025],
    feature: 'Why first step targets for someone who walks little are small and still worth it.',
  },
  {
    id: 'bull_some_activity',
    topics: ['activity', 'sitting'],
    keywords: ['exercise', 'activity', 'move', 'gym', 'workout', 'enough', 'sitting'],
    phrases: ['some is better than none', 'not enough exercise', 'how much exercise', 'is a little exercise'],
    finding: 'The World Health Organization guidelines say some physical activity is better than none.',
    strength: 'strong',
    caveat: 'A guideline; it gives no safe number of sitting hours.',
    sources: [x.bull2020],
    feature: 'Why move-more tasks can be as small as a few minutes.',
  },
  {
    id: 'dunstan_sitting_breaks',
    topics: ['sitting', 'activity'],
    keywords: ['sitting', 'sit', 'desk', 'couch', 'sofa', 'get up', 'stand up'],
    phrases: ['sitting too long', 'sitting all day', 'break up sitting', 'get up and walk'],
    finding:
      'In 19 adults, 2-minute light walks every 20 minutes of sitting lowered blood sugar and insulin after a meal compared with sitting straight through.',
    strength: 'moderate',
    caveat: 'A small lab study of 19 middle-aged adults with overweight or obesity, over one five-hour session.',
    sources: [x.dunstan2012],
    feature: 'Why your plan may pair a long scrolling session with a short walk or stretch.',
  },

  // ---------- breaks ----------
  {
    id: 'breaks_oasis_cravings',
    topics: ['breaks', 'cravings'],
    keywords: ['craving', 'urge', 'puzzle', 'tetris', 'blocks', 'game', 'keep scrolling'],
    phrases: ['moss blocks', 'oasis blocks', 'urge to scroll', 'block game', 'why a game'],
    finding: BREAKS.oasis_blocks.evidence.finding,
    strength: 'moderate',
    caveat: 'The studies used Tetris and measured food, drink, drug and other cravings, not the urge to scroll.',
    sources: [ref('skorkaBrown2014'), ref('skorkaBrown2015')],
    feature: 'Why Moss Blocks is a short block-fitting break.',
  },
  {
    id: 'breaks_breathe',
    topics: ['breaks', 'breathing'],
    keywords: ['breath', 'breathe', 'breathing', 'calm', 'stress', 'relax'],
    phrases: ['breathe with lumi', 'slow breathing', 'does breathing help', 'breathing exercise'],
    finding: BREAKS.breathe.evidence.finding,
    strength: 'moderate',
    caveat: 'Mostly small trials of many kinds of breathwork, with modest effects.',
    sources: [ref('fincham2023'), ref('shao2024'), ref('laborde2022')],
    feature: 'Why Breathe with Lumi uses slow breaths, a common pace in this research.',
  },
  {
    id: 'breaks_stretch',
    topics: ['breaks', 'micro_breaks'],
    keywords: ['stretch', 'short break', 'tired', 'fatigue', 'energy', 'break'],
    phrases: ['stretch break', 'micro break', 'do breaks help', 'short breaks'],
    finding: BREAKS.stretch.evidence.finding,
    strength: 'moderate',
    caveat: 'Small effects, and no reliable boost to demanding tasks.',
    sources: [ref('albulescu2022')],
    feature: 'Why the Stretch break is two minutes.',
  },
  {
    id: 'breaks_find_lumi',
    topics: ['breaks', 'nature_attention'],
    keywords: ['nature', 'forest', 'green', 'outside', 'park', 'trees'],
    phrases: ['find lumi', 'nature scene', 'nature walk', 'why nature'],
    finding: BREAKS.find_suki.evidence.finding,
    strength: 'moderate',
    caveat: 'The study used real nature photos and walks; the game is a lighter, illustrated version.',
    sources: [ref('berman2008')],
    feature: 'Why Find Lumi is set in a forest valley.',
  },

  // ---------- habits, streaks and planning ----------
  {
    id: 'lally_66_days',
    topics: ['habits'],
    keywords: ['habit', 'how long', 'days', 'automatic', 'stick', 'weeks', 'months'],
    phrases: ['how long does a habit', 'how long to form', 'how long to build', '21 days', '66 days', 'become automatic', 'form a habit', 'habit take'],
    finding:
      'In a study that followed 82 people, new daily habits took 18 to 254 days to feel automatic, about 66 days on average.',
    strength: 'moderate',
    caveat: 'One small study of habits people chose themselves; 66 days is an average, not a rule.',
    sources: [x.lally2010, x.gardner2012],
    feature: 'Why Vera keeps your plan small and steady for weeks rather than expecting change in a few days.',
  },
  {
    id: 'lally_missed_day',
    topics: ['habits', 'streaks'],
    keywords: ['missed', 'miss', 'skip', 'slip', 'failed', 'broke', 'ruin', 'lapse', 'one day'],
    phrases: ['missed a day', 'miss a day', 'skipped a day', 'broke my streak', 'lost my streak', 'ruined my progress', 'start over'],
    finding: 'Missing one chance to do a new habit did not materially affect how the habit formed.',
    strength: 'moderate',
    caveat: 'One small study; it looked at single missed days, not long breaks.',
    sources: [x.lally2010],
    feature: `Why streaks are forgiving: a freeze every ${FREEZE_EVERY} days in a row (up to ${MAX_FREEZES}) and ${REPAIR_WINDOW_DAYS * 24} hours to repair a missed day.`,
  },
  {
    id: 'gardner_small_consistent',
    topics: ['habits', 'planning'],
    keywords: ['small', 'same time', 'cue', 'routine', 'trigger', 'stack', 'consistent', 'context'],
    phrases: ['habit stacking', 'same time every day', 'start small', 'tiny habits', 'small steps'],
    finding: 'Habit advice that holds up: pick a small change and repeat it in the same situation, like the same time or place each day.',
    strength: 'moderate',
    caveat: 'A summary of habit research for doctors, not a trial of the advice itself.',
    sources: [x.gardner2012, x.lally2010],
    feature: 'Why plan tasks are small and tied to a moment in your day.',
  },
  {
    id: 'gollwitzer_if_then',
    topics: ['planning', 'goals'],
    keywords: ['plan', 'if then', 'when then', 'intention', 'follow through', 'stick to'],
    phrases: ['if then plan', 'implementation intention', 'follow through', 'stick to my plan'],
    finding:
      'Across 94 tests, if-then plans ("when this happens, I will do that") helped people reach their goals, a medium-to-large effect.',
    strength: 'strong',
    caveat: 'Mostly lab studies of many kinds of goals; it does not compare if-then plans with other methods.',
    sources: [x.gollwitzer2006],
    feature: 'Why each task in your plan says when and how you will do it.',
  },
  {
    id: 'michie_self_monitoring',
    topics: ['self_monitoring', 'planning'],
    keywords: ['track', 'tracking', 'monitor', 'numbers', 'stats', 'feedback', 'measure'],
    phrases: ['does tracking help', 'why track', 'tracking my', 'self monitoring', 'see my numbers'],
    finding:
      'In 122 healthy eating and activity programmes, tracking your own behaviour worked best when combined with goals, feedback or review.',
    strength: 'moderate',
    caveat: 'Comparisons across programmes, about eating and activity, not phone use.',
    sources: [x.michie2009],
    feature: 'Why Vera shows your numbers next to targets and your plan adjusts to how you did.',
  },
  {
    id: 'michie_com_b',
    topics: ['planning', 'motivation'],
    keywords: ['why cant i', 'barrier', 'motivation', 'capability', 'opportunity', 'struggle', 'hard'],
    phrases: ['why cant i stop', 'why is it so hard', 'what is stopping me', 'com b'],
    finding:
      'A widely used framework says behaviour depends on capability, opportunity and motivation, so the fix should match what is getting in the way.',
    strength: 'moderate',
    caveat: 'A framework for designing programmes, not a measured effect.',
    sources: [x.michie2011],
    feature: 'Why your plan may change your surroundings, like where the phone is at night, and not only ask for willpower.',
  },
  {
    id: 'locke_specific_goals',
    topics: ['goals'],
    keywords: ['goal', 'specific', 'challenging', 'hard goal', 'target', 'ambitious'],
    phrases: ['specific goals', 'set goals', 'how hard should', 'bigger goal', 'harder goal'],
    finding: 'Specific, challenging goals tend to beat "do your best", when people are committed to them.',
    strength: 'strong',
    caveat: 'Mostly from work tasks; for complex goals, learning goals can work better.',
    sources: [x.locke2002],
    feature: 'Why targets get harder only after you met them, and ease when they were missed.',
  },
  {
    id: 'fogg_make_it_easy',
    topics: ['motivation', 'planning'],
    keywords: ['easy', 'easier', 'motivation', 'lazy', 'no energy', 'simple', 'tiny'],
    phrases: ['no motivation', 'not motivated', 'too lazy', 'make it easier', 'feel lazy'],
    finding: 'A design model says behaviour happens when motivation, ability and a prompt come together, so making a task easier helps when motivation is low.',
    strength: 'emerging',
    caveat: 'A design model, not tested in the paper itself.',
    sources: [x.fogg2009],
    feature: 'Why Vera makes your plan lighter after quiet days instead of pushing harder.',
  },
  {
    id: 'ryan_deci_autonomy',
    topics: ['motivation'],
    keywords: ['pressure', 'choice', 'choose', 'guilt', 'shame', 'forced', 'nag', 'reward'],
    phrases: ['why doesnt lumi push', 'why so gentle', 'tough love', 'guilt trip', 'force myself'],
    finding: 'Feeling free to choose, capable and connected to others supports lasting motivation and wellbeing.',
    strength: 'strong',
    caveat: 'A broad theory, mostly measured with questionnaires.',
    sources: [x.ryan2000],
    feature: 'Why Lumi never pressures you and every change waits for your Yes.',
  },
  {
    id: 'johnson_gamification',
    topics: ['streaks'],
    keywords: ['streak', 'streaks', 'gamification', 'game', 'points', 'badges', 'duolingo', 'work'],
    phrases: ['do streaks work', 'are streaks good', 'does gamification work', 'streaks help'],
    finding:
      'A review of 19 papers on game elements in health apps found positive effects in 59% and mixed effects in 41%.',
    strength: 'moderate',
    caveat: 'Mostly moderate or lower quality studies; the added value of the game parts themselves is unproven.',
    sources: [x.johnson2016],
    feature: 'Why the streak is a gentle record of small wins, with no leaderboard.',
  },
  {
    id: 'ingalls_streak_loss',
    topics: ['streaks'],
    keywords: ['streak', 'lost', 'broke', 'ended', 'sad', 'upset', 'gutted', 'pressure'],
    phrases: ['lost my streak', 'broke my streak', 'streak ended', 'streak pressure', 'sad about my streak', 'streak anxiety'],
    finding:
      'In 17 runners whose long streaks ended, some described a grieving process, more so when very attached to the streak, though the authors judged the backfire risk small.',
    strength: 'emerging',
    caveat: 'One small interview study of runners, not app streaks.',
    sources: [x.ingalls2026],
    feature: `Why freezes and a ${REPAIR_WINDOW_DAYS * 24} hour repair window protect your streak.`,
  },
  {
    id: 'ekers_small_actions_mood',
    topics: ['mood'],
    keywords: ['low', 'down', 'sad', 'mood', 'blue', 'flat', 'meh', 'unmotivated'],
    phrases: ['feel low', 'feeling down', 'low mood', 'feel better', 'lift my mood'],
    finding:
      'In 26 trials, behavioural activation, which builds in small rewarding activities, reduced symptoms of depression more than control conditions.',
    strength: 'strong',
    caveat: 'These were programmes run with professionals; Vera is not a therapy and does not replace one.',
    sources: [x.ekers2014],
    feature: 'Why your plan may include a small, pleasant activity on harder days.',
  },
];

/** Every source in the library, by id (for links the reply may contain). */
export const RESEARCH_SOURCES: Record<string, ResearchSource> = Object.fromEntries(
  RESEARCH.flatMap((e) => e.sources).map((s) => [s.id, s]),
);

/** True when [url] is the doi.org link of a source in this library (for guardrails). */
export function isLibraryLink(url: string): boolean {
  const u = url.replace(/[.,;:!?]+$/, '').toLowerCase();
  return Object.values(RESEARCH_SOURCES).some(
    (s) => u === doiLink(s.doi).toLowerCase() || u === `doi.org/${s.doi}`.toLowerCase(),
  );
}
