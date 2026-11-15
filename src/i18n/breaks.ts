import type { BreakId } from '../breaks/catalog';
import type { ReasonKey, STRETCHES } from '../breaks/engine';
import { breaksGames } from './breaksGames';

/**
 * Strings for the breaks: the hub where Suki suggests one, the shared play and result screens,
 * Breathe with Suki and the stretch break. Same rules as en.ts: sentence case, no exclamation
 * marks, no emoji, no em dashes, no joined-dot strings, never a "brain training" claim.
 */
const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);
const minutes = (n: number) => `${n} ${plural(n, 'minute', 'minutes')}`;
const seconds = (n: number) => `${n} ${plural(n, 'second', 'seconds')}`;
/** "a, b and c". */
export const listText = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

type StretchId = (typeof STRETCHES)[number];

export const breaks = {
  hubTitle: 'Take a break',

  /** Every break by id: its name and one short line about what you do. */
  names: {
    oasis_blocks: { title: breaksGames.oasis.title, about: 'Fit blocks into the sand and clear rows.' },
    breathe: { title: 'Breathe with Suki', about: 'Slow breaths in time with a glowing sphere.' },
    stretch: { title: 'Stretch break', about: 'Three gentle stretches you can do where you are.' },
    find_suki: { title: breaksGames.find.title, about: 'Look over a calm desert scene and spot Suki.' },
  } satisfies Record<BreakId, { title: string; about: string }>,

  /** Why a break is suggested, from the engine's reasons. The number is always measured. */
  reasons: {
    rot_over_limit: (n?: number) =>
      n != null ? `${n} brainrot ${plural(n, 'minute', 'minutes')} this session` : 'A lot of brainrot this session',
    many_videos: (n?: number) => (n != null ? `${n} ${plural(n, 'video', 'videos')} today` : 'Lots of videos today'),
    long_session: (n?: number) =>
      n != null ? `${n} ${plural(n, 'minute', 'minutes')} of scrolling without a pause` : 'A long scroll without a pause',
    screen_high: (n?: number) =>
      n != null ? `${n} ${plural(n, 'minute', 'minutes')} on these apps today` : 'A lot of time on these apps today',
    late_night: (_n?: number) => 'It is late, a good time to wind down',
    sleep_goal: (_n?: number) => 'You are working on sleep, and it is evening',
    tired_attention: (n?: number) =>
      n != null ? `${n} ${plural(n, 'minute', 'minutes')} of quick clips this session` : 'A long run of quick clips',
    you_finish_it: (_n?: number) => 'You usually finish this one',
    new_for_you: (_n?: number) => 'You have not tried this one yet',
  } satisfies Record<ReasonKey, (n?: number) => string>,

  hub: {
    subtitle: 'A short break to reset after scrolling.',
    close: 'Close breaks',
    recentTitle: 'Your recent breaks',
    recentRow: (level: number, finished: boolean, when: string) =>
      `${finished ? 'Finished' : 'Stopped early'} at level ${level}, ${when}.`,
    /** What Suki says, by the break she picked. */
    suki: {
      oasis_blocks: 'How about a small puzzle for a few minutes? Then see how the pull to scroll feels.',
      breathe: 'Let us slow down together for a couple of minutes.',
      stretch: 'How about a quick stretch, right where you are?',
      find_suki: 'Rest your eyes on a calm desert scene. I am hiding somewhere in it.',
    } satisfies Record<BreakId, string>,
    sukiLabel: 'Suki picked this one',
    noReason: 'A short break to reset after scrolling',
    minutes,
    level: (n: number) => `Level ${n}`,
    start: 'Start',
    startA11y: (title: string, n: number) => `Start ${title}, ${minutes(n)}`,
    another: 'Try another',
    rowMeta: (n: number, level: number) => `${minutes(n)}, level ${level}`,
    rowHint: 'Starts this break',
    loading: 'Suki is picking a break',
    errorTitle: 'Breaks did not load',
    errorBody: 'Something went wrong reading your data. Try again in a moment.',
    retry: 'Try again',
  },

  /** Links to the studies behind a break. */
  study: {
    one: 'Read the study',
    many: 'Read the studies',
    a11y: (title: string) => `Read the study: ${title}`,
    hint: 'Opens in your browser',
  },

  /** The screen before every break: how to play, this round's goal and why it helps. */
  intro: {
    howTitle: 'How to play',
    roundTitle: 'This round',
    whyTitle: 'Why it helps',
    stepA11y: (n: number, total: number, line: string) => `Step ${n} of ${total}. ${line}`,
    start: 'Start',
    startA11y: (title: string) => `Start ${title}`,
    notNow: 'Not now',
    close: 'Close without starting',
    stopAnytime: 'You can stop at any time with the close button. Stopping early still counts as a break.',
    steps: {
      oasis_blocks: [
        'Drag a block from the tray onto the board, or tap a block and then tap a spot for it.',
        'Fill a whole row or column and it washes away.',
        'You get three blocks at a time. New ones come once all three are placed.',
        'If nothing fits, a breeze moves some old sand away so you can keep going.',
      ],
      breathe: [
        'Sit or lie down comfortably and let your shoulders drop.',
        'Breathe in while the sphere grows and out while it shrinks.',
        'The pace runs on its own. Hold the sphere while you breathe in, if you like.',
      ],
      stretch: [
        'Each stretch starts with a few seconds to get into position.',
        'Then hold it gently while the ring counts down. One-sided stretches tell you when to switch sides.',
        'Move slowly and stop if anything hurts. Skip any stretch that does not suit you.',
      ],
      find_suki: [
        'Look slowly over the desert scene. Suki and a few small things are tucked into it, each with a dark outline.',
        'Tap a thing when you spot it. The list under the scene shows what is left to find.',
        'A wrong tap costs nothing. If nothing is found for a while, Suki whispers a hint.',
      ],
    } satisfies Record<BreakId, readonly string[]>,
    goal: {
      oasis_blocks: (lines: number, time: string) => `Clear ${lines} ${plural(lines, 'line', 'lines')} within ${time}.`,
      find_suki: (n: number, time: string) => `Find ${n} ${plural(n, 'thing', 'things')}, Suki among them, within ${time}.`,
      breathe: (n: number, inS: number, outS: number, time: string) =>
        `${n} slow ${plural(n, 'breath', 'breaths')}, ${seconds(inS)} in and ${seconds(outS)} out. About ${time}.`,
      /** `names` is already a list in words ("neck tilt, reach up and side bend"). */
      stretch: (n: number, holdS: number, names: string) =>
        `${n} ${plural(n, 'stretch', 'stretches')}, held for ${seconds(holdS)} each: ${names}.`,
    },
  },

  play: {
    stop: 'Stop this break',
    loading: 'Getting your break ready',
    errorTitle: 'This break did not load',
    errorBody: 'Something went wrong reading your data. Try again in a moment.',
    retry: 'Try again',
    back: 'Go back',
  },

  result: {
    /** Warm one-liners, picked by the round's seed so they vary. */
    done: {
      oasis_blocks: ['Nice work. Your thumbs had a different job for a while.', 'Good puzzling. The sand looks tidier now.'],
      breathe: ['That was calm. Take it with you.', 'Lovely slow breathing.'],
      stretch: ['That is better. Shoulders down, chin up.', 'Good stretching. Your body had a moment too.'],
      find_suki: ['A calm minute in the desert. Thanks for looking.', 'Good eyes. Thanks for keeping me company.'],
    } satisfies Record<BreakId, readonly string[]>,
    quit: [
      'Stopping is fine. You still stepped away from the feed.',
      'Any break counts. Come back whenever you like.',
      'That is fine. A short pause is still a pause.',
    ],
    /** The round's score in plain words. */
    score: {
      oasis_blocks: (n: number, total: number) => `Cleared ${n} of ${total} ${plural(total, 'row', 'rows')}`,
      breathe: (n: number, total: number) => `${n} of ${total} slow breaths`,
      stretch: (n: number, total: number) => `${n} of ${total} ${plural(total, 'stretch', 'stretches')} done`,
      find_suki: (n: number, total: number) => `Found ${n} of ${total}`,
    } satisfies Record<BreakId, (n: number, total: number) => string>,
    away: (time: string) => `${time} away from the feed`,
    time: (m: number, s: number) =>
      m === 0 ? seconds(s) : s === 0 ? minutes(m) : `${minutes(m)} ${seconds(s)}`,
    next: {
      harder: 'Next time will be a little harder.',
      longer: 'Next time will be a little longer.',
      gentler: 'Next time will be a little gentler.',
      same: 'Next time stays at this level.',
    },
    another: 'Another break',
    finish: 'Done',
  },

  breathe: {
    title: 'Breathe with Suki',
    ready: 'Get comfortable',
    in: 'Breathe in',
    out: 'Breathe out',
    count: (n: number, total: number) => `${n} of ${total}`,
    countA11y: (n: number, total: number) => `Breath ${n} of ${total}`,
    pace: (inS: number, outS: number) => `${seconds(inS)} in, ${seconds(outS)} out`,
    hold: 'Hold the sphere as you breathe in, if you like',
    holdA11y: 'Breathing sphere. Hold it while you breathe in, if you like.',
    left: (n: number) => seconds(n),
  },

  stretch: {
    title: 'Stretch break',
    of: (n: number, total: number) => `Stretch ${n} of ${total}`,
    ready: 'Get into position',
    holding: 'Hold gently',
    switchSides: 'Now switch sides',
    done: 'Nicely done',
    left: (n: number) => `${seconds(n)} left`,
    next: 'Next',
    nextA11y: 'Next stretch',
    finish: 'Finish',
    finishA11y: 'Finish the stretch break',
    skip: 'Skip',
    skipA11y: 'Skip this stretch',
    items: {
      neck_tilt: { name: 'Neck tilt', lines: ['Let one ear drift slowly toward your shoulder.', 'Halfway through, switch sides.'] },
      shoulder_roll: {
        name: 'Shoulder rolls',
        lines: ['Lift your shoulders to your ears, then roll them back and down.', 'Slow and easy, again and again.'],
      },
      chest_open: { name: 'Chest opener', lines: ['Clasp your hands behind you and draw your shoulders back.', 'Lift your chest and breathe.'] },
      wrist_circles: {
        name: 'Wrist circles',
        lines: ['Hold your hands in front of you and draw slow circles.', 'Halfway through, change direction.'],
      },
      reach_up: { name: 'Reach up', lines: ['Stretch both arms over your head and reach high.', 'Keep your shoulders soft.'] },
      side_bend: { name: 'Side bend', lines: ['Raise one arm and lean gently to the other side.', 'Halfway through, switch sides.'] },
      seated_twist: {
        name: 'Seated twist',
        lines: ['Sit tall and turn your upper body to one side.', 'Halfway through, turn the other way.'],
      },
      calf_raise: { name: 'Calf raises', lines: ['Stand tall, rise onto your toes, then lower slowly.', 'Hold a wall or chair if you like.'] },
      far_focus: {
        name: 'Look far away',
        lines: ['Find something far off, out of a window if you can.', 'Rest your eyes on it and let your face relax.'],
      },
      forward_fold: {
        name: 'Forward fold',
        lines: ['Stand with soft knees and let your upper body hang down.', 'Rise slowly when you are done.'],
      },
    } satisfies Record<StretchId, { name: string; lines: readonly string[] }>,
  },

  ...breaksGames,
} as const;
