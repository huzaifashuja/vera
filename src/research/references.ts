/**
 * Every study Sukoon cites, checked against the DOI registry (doi.org) and Crossref on
 * 2026-11-14: titles, authors, venues, years and DOIs below are as registered. Each entry
 * says what it supports in the app. Do not add a claim without a verified entry here, and keep
 * the in-app wording within what the study found (see docs/RESEARCH.md).
 */
export type Reference = {
  id: ReferenceId;
  /** Short form for in-app source lines: "Chiossi and others, CHI 2023". */
  cite: string;
  authors: string;
  year: number;
  title: string;
  venue: string;
  doi: string;
};

export type ReferenceId =
  | 'chiossi2023'
  | 'nguyen2025'
  | 'skorkaBrown2014'
  | 'skorkaBrown2015'
  | 'fincham2023'
  | 'shao2024'
  | 'laborde2022'
  | 'albulescu2022'
  | 'berman2008'
  | 'kheirinejad2022';

export const REFERENCES: Record<ReferenceId, Reference> = {
  chiossi2023: {
    id: 'chiossi2023',
    cite: 'Chiossi and others, CHI 2023',
    authors: 'Chiossi, F., Haliburton, L., Ou, C., Butz, A., Schmidt, A.',
    year: 2023,
    title: 'Short-Form Videos Degrade Our Capacity to Retain Intentions: Effect of Context Switching On Prospective Memory',
    venue: 'Proceedings of the 2023 CHI Conference on Human Factors in Computing Systems',
    doi: '10.1145/3544548.3580778',
  },
  nguyen2025: {
    id: 'nguyen2025',
    cite: 'Nguyen and others, Psychological Bulletin 2025',
    authors: 'Nguyen, L., Walters, J., Paul, S., Monreal Ijurco, S., Rainey, G. E., Parekh, N., Blair, G., Darrah, M.',
    year: 2025,
    title: 'Feeds, feelings, and focus: A systematic review and meta-analysis examining the cognitive and mental health correlates of short-form video use',
    venue: 'Psychological Bulletin, 151(9), 1125-1146',
    doi: '10.1037/bul0000498',
  },
  skorkaBrown2014: {
    id: 'skorkaBrown2014',
    cite: 'Skorka-Brown and others, Appetite 2014',
    authors: 'Skorka-Brown, J., Andrade, J., May, J.',
    year: 2014,
    title: "Playing 'Tetris' reduces the strength, frequency and vividness of naturally occurring cravings",
    venue: 'Appetite, 76, 161-165',
    doi: '10.1016/j.appet.2014.01.073',
  },
  skorkaBrown2015: {
    id: 'skorkaBrown2015',
    cite: 'Skorka-Brown and others, Addictive Behaviors 2015',
    authors: 'Skorka-Brown, J., Andrade, J., Whalley, B., May, J.',
    year: 2015,
    title: 'Playing Tetris decreases drug and other cravings in real world settings',
    venue: 'Addictive Behaviors, 51, 165-170',
    doi: '10.1016/j.addbeh.2015.07.020',
  },
  fincham2023: {
    id: 'fincham2023',
    cite: 'Fincham and others, Scientific Reports 2023',
    authors: 'Fincham, G. W., Strauss, C., Montero-Marin, J., Cavanagh, K.',
    year: 2023,
    title: 'Effect of breathwork on stress and mental health: A meta-analysis of randomised-controlled trials',
    venue: 'Scientific Reports, 13, 432',
    doi: '10.1038/s41598-022-27247-y',
  },
  shao2024: {
    id: 'shao2024',
    cite: 'Shao and others, Mindfulness 2024',
    authors: 'Shao, R., Man, I. S. C., Lee, T. M. C.',
    year: 2024,
    title: 'The Effect of Slow-Paced Breathing on Cardiovascular and Emotion Functions: A Meta-Analysis and Systematic Review',
    venue: 'Mindfulness, 15, 1-18',
    doi: '10.1007/s12671-023-02294-2',
  },
  laborde2022: {
    id: 'laborde2022',
    cite: 'Laborde and others, Neuroscience and Biobehavioral Reviews 2022',
    authors: 'Laborde, S., Allen, M. S., Borges, U., and others',
    year: 2022,
    title: 'Effects of voluntary slow breathing on heart rate and heart rate variability: A systematic review and a meta-analysis',
    venue: 'Neuroscience and Biobehavioral Reviews, 138, 104711',
    doi: '10.1016/j.neubiorev.2022.104711',
  },
  albulescu2022: {
    id: 'albulescu2022',
    cite: 'Albulescu and others, PLOS ONE 2022',
    authors: 'Albulescu, P., Macsinga, I., Rusu, A., Sulea, C., Bodnaru, A., Tulbure, B. T.',
    year: 2022,
    title: 'Give me a break! A systematic review and meta-analysis on the efficacy of micro-breaks for increasing well-being and performance',
    venue: 'PLOS ONE, 17(8), e0272460',
    doi: '10.1371/journal.pone.0272460',
  },
  kheirinejad2022: {
    id: 'kheirinejad2022',
    cite: 'Kheirinejad and others, Personal and Ubiquitous Computing 2022',
    authors: 'Kheirinejad, S., Visuri, A., Ferreira, D., Hosio, S.',
    year: 2022,
    title: '"Leave your smartphone out of bed": quantitative analysis of smartphone use effect on sleep quality',
    venue: 'Personal and Ubiquitous Computing, 27(2), 447-466',
    doi: '10.1007/s00779-022-01694-w',
  },
  berman2008: {
    id: 'berman2008',
    cite: 'Berman and others, Psychological Science 2008',
    authors: 'Berman, M. G., Jonides, J., Kaplan, S.',
    year: 2008,
    title: 'The Cognitive Benefits of Interacting With Nature',
    venue: 'Psychological Science, 19(12), 1207-1212',
    doi: '10.1111/j.1467-9280.2008.02225.x',
  },
};

/** The paper's page, through the DOI resolver (always the publisher's real page). */
export const doiUrl = (ref: Reference) => `https://doi.org/${ref.doi}`;
