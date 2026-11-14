/**
 * The breaks (short restorative mini-games) and the research each one rests on. These are framed
 * as breaks after scrolling, never as brain training: claims that games raise general cognition do
 * not hold up (the US FTC fined Lumosity in 2016 for them). Copy stays honest: "a short break".
 */
import { REFERENCES, type Reference } from '../research/references';

export type BreakId = 'oasis_blocks' | 'breathe' | 'stretch' | 'find_suki';

export const BREAK_IDS: BreakId[] = ['oasis_blocks', 'breathe', 'stretch', 'find_suki'];

export type BreakInfo = {
  id: BreakId;
  /** Typical length, for the card. */
  minutes: number;
  /** What it helps with, in research terms (for the code and the "why" line, not a claim). */
  helps: 'cravings' | 'stress' | 'fatigue' | 'attention';
  /**
   * The verified studies behind it (src/research/references.ts, all checked on doi.org). `source`
   * is the short in-app line, `finding` stays within what the studies found, `refs` link to them.
   */
  evidence: { source: string; finding: string; refs: Reference[] };
};

export const BREAKS: Record<BreakId, BreakInfo> = {
  oasis_blocks: {
    id: 'oasis_blocks',
    minutes: 3,
    helps: 'cravings',
    evidence: {
      source: 'Skorka-Brown and others, Appetite 2014 and Addictive Behaviors 2015',
      // The studies used Tetris and measured food, drink, drug and other cravings, not the urge to
      // scroll. Oasis Blocks is an original puzzle built on the same idea: a short visuospatial task.
      finding: 'In two studies, three minutes of a block-fitting puzzle lowered how strong cravings felt.',
      refs: [REFERENCES.skorkaBrown2014, REFERENCES.skorkaBrown2015],
    },
  },
  breathe: {
    id: 'breathe',
    minutes: 2,
    helps: 'stress',
    evidence: {
      source: 'Fincham and others 2023, Shao and others 2024, Laborde and others 2022',
      // Six breaths a minute is a common slow pace in this research (Laborde 2022), not a finding.
      finding: 'Reviews of many trials found breathing exercises lowered stress, and slow breathing eased negative feelings.',
      refs: [REFERENCES.fincham2023, REFERENCES.shao2024, REFERENCES.laborde2022],
    },
  },
  stretch: {
    id: 'stretch',
    minutes: 2,
    helps: 'fatigue',
    evidence: {
      source: 'Albulescu and others, PLOS ONE 2022',
      finding: 'A review of 22 study groups found breaks of ten minutes or less raised energy and lowered tiredness.',
      refs: [REFERENCES.albulescu2022],
    },
  },
  find_suki: {
    id: 'find_suki',
    minutes: 1,
    helps: 'attention',
    evidence: {
      source: 'Berman and others, Psychological Science 2008',
      // The study used real nature photos and walks; an illustrated scene is a lighter version.
      finding: 'Looking at nature scenes helped attention recover after a tiring task.',
      refs: [REFERENCES.berman2008],
    },
  },
};
