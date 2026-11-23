import { config } from '../config';

/**
 * Strings for the first-time guide: Lumi shows each bottom tab once after setup (src/ui/GuideTour.tsx).
 * Same rules as en.ts: sentence case, no exclamation marks, no emoji, no em dashes, no joined-dot
 * strings. Each step has a short title and two or three points, each under 80 characters.
 */
const clock = (min: number) => `${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')}`;

export type GuideStep = { title: string; points: readonly string[] };

export const guide = {
  /** One step per tab, in tab order: Today, Insights, Feed, Breaks, Settings. */
  steps: [
    {
      title: 'Today',
      points: [
        'Your plan has 3 small actions, made each day from your own numbers.',
        'One done keeps your streak. The week strip fills in as you finish them.',
        `I remind you at your usual time, and at ${clock(config.atRiskMin)} if nothing is done yet.`,
      ],
    },
    {
      title: 'Insights',
      points: [
        'Your week of video time and your brainrot level, sorted on this phone.',
        'Brainrot counts low-effort clips and AI-made ones.',
        'Tap Why this limit to see the research behind it.',
      ],
    },
    {
      title: 'Feed',
      points: [
        'Your daily limits: videos, minutes, brainrot and time lying down.',
        'Your plan sets them, and you can change any of them.',
        'Cross one and I check in, with a box over the feed or a short note.',
      ],
    },
    {
      title: 'Breaks',
      points: [
        'I pick a short game from your day: how long you scrolled, the time, your goals.',
        'The level follows how your last rounds went. At night it is slow breathing.',
      ],
    },
    {
      title: 'Settings',
      points: [
        'Captions and screens stay on this phone. Only daily totals shape your plan.',
        'The daily verse, reminders, quiet hours and your account live here.',
      ],
    },
  ] satisfies readonly GuideStep[],
  count: (n: number, total: number) => `${n} of ${total}`,
  next: 'Next',
  start: 'Start',
  skip: 'Skip',
  skipHint: 'Closes the guide. You can see it again in Settings.',
  /** Settings row that starts the guide again. */
  replay: 'Show me around again',
  replayHint: 'Lumi shows you each tab once more.',
} as const;
