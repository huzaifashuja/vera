import { BREAK_IDS, type BreakId } from './catalog';

/**
 * The break engine: which break to suggest right now (from the user's own data and the research
 * in catalog.ts), what level each break is at (adaptive, from how past rounds went), and a fresh
 * round for each game (seeded, so every round is different but reproducible in tests).
 * Pure functions, no I/O.
 */

// ---------- data in ----------

/** One finished or abandoned break, from the break_sessions table. */
export type BreakRecord = {
  game: BreakId;
  startedAt: number;
  durationS: number;
  completed: boolean;
  level: number;
  /** 0..1 for the round (rows cleared of the target, items found, breaths done). */
  score: number | null;
};

/** What the phone knows right now. Every number is measured; null when not available. */
export type BreakContext = {
  now: number;
  hour: number;
  /** Brainrot (or AI-made) minutes in the open scrolling session, and its limit. */
  sessionRotMin: number;
  sessionMin: number;
  rotLimit: number;
  todayRotMin: number;
  todayVideos: number;
  videoLimit: number;
  todayScreenMin: number | null;
  screenLimit: number;
  goals: string[];
  /** Newest first. */
  history: BreakRecord[];
};

// ---------- recommendation ----------

export type ReasonKey =
  | 'rot_over_limit'
  | 'many_videos'
  | 'long_session'
  | 'screen_high'
  | 'late_night'
  | 'sleep_goal'
  | 'tired_attention'
  | 'you_finish_it'
  | 'new_for_you';

export type Suggestion = {
  id: BreakId;
  score: number;
  /** The strongest reasons, best first, with the measured number behind each. */
  reasons: { key: ReasonKey; value?: number }[];
};

const lateNight = (h: number) => h >= 23 || h < 5;

/** Completion rate of a game over its last few rounds, or null if never played. */
function completionRate(history: BreakRecord[], id: BreakId): number | null {
  const mine = history.filter((r) => r.game === id).slice(0, 8);
  if (!mine.length) return null;
  return mine.filter((r) => r.completed).length / mine.length;
}

/**
 * Every break, best first. Each gets points for the situations its research covers, points for
 * how the user has taken to it before, and a small penalty if it was the last one played, so
 * suggestions rotate. Late at night the stimulating games step back and breathing steps up.
 */
export function suggestBreaks(ctx: BreakContext): Suggestion[] {
  const late = lateNight(ctx.hour);
  const reasons = new Map<BreakId, Suggestion['reasons']>(BREAK_IDS.map((id) => [id, []]));
  const score = new Map<BreakId, number>(BREAK_IDS.map((id) => [id, 0]));
  const add = (id: BreakId, points: number, key?: ReasonKey, value?: number) => {
    score.set(id, (score.get(id) ?? 0) + points);
    if (key && points > 0) reasons.get(id)!.push({ key, value: value != null ? Math.round(value) : undefined });
  };

  // Strong pull to keep scrolling: a puzzle that takes eyes and hands (cravings research).
  if (ctx.rotLimit > 0 && ctx.sessionRotMin >= ctx.rotLimit) add('oasis_blocks', 3, 'rot_over_limit', ctx.sessionRotMin);
  else if (ctx.sessionRotMin >= ctx.rotLimit / 2) add('oasis_blocks', 1.5, 'rot_over_limit', ctx.sessionRotMin);
  if (ctx.videoLimit > 0 && ctx.todayVideos >= ctx.videoLimit * 0.8) add('oasis_blocks', 1.5, 'many_videos', ctx.todayVideos);

  // Long still sessions: get up and move (micro-break research).
  if (ctx.sessionMin >= 15) add('stretch', 3, 'long_session', ctx.sessionMin);
  else if (ctx.sessionMin >= 8) add('stretch', 1.5, 'long_session', ctx.sessionMin);
  if (ctx.todayScreenMin != null && ctx.screenLimit > 0 && ctx.todayScreenMin >= ctx.screenLimit * 0.8) {
    add('stretch', 1.5, 'screen_high', ctx.todayScreenMin);
  }
  if (ctx.goals.includes('movement')) add('stretch', 0.5);

  // Night, or winding down with a sleep goal: slow breathing (breathwork research).
  if (late) add('breathe', 4, 'late_night');
  else if (ctx.goals.includes('sleep') && ctx.hour >= 21) add('breathe', 2.5, 'sleep_goal');
  add('breathe', 0.5);

  // Attention worn down by a long run of fast clips: a calm scene (attention restoration).
  if (ctx.sessionMin >= 10 && ctx.sessionRotMin >= 5) add('find_suki', 2, 'tired_attention', ctx.sessionMin);
  add('find_suki', 0.3);

  if (late) {
    add('oasis_blocks', -3);
    add('find_suki', -1);
    add('stretch', -1);
  }

  // The user's own history: breaks they finish rise, ones they quit fall, new ones get a nudge.
  const last = ctx.history[0]?.game;
  for (const id of BREAK_IDS) {
    const rate = completionRate(ctx.history, id);
    if (rate == null) add(id, 0.4, 'new_for_you');
    else if (rate >= 0.7) add(id, 1.2 * rate, 'you_finish_it');
    else add(id, 2 * (rate - 0.5));
    if (id === last) add(id, -1.5);
  }

  // Situational reasons (the measured moment) explain better than personal ones, so they go first.
  const personal = (k: ReasonKey) => k === 'you_finish_it' || k === 'new_for_you';
  const ordered = (id: BreakId) =>
    [...reasons.get(id)!].sort((a, b) => Number(personal(a.key)) - Number(personal(b.key))).slice(0, 2);
  return BREAK_IDS.map((id) => ({ id, score: Math.round((score.get(id) ?? 0) * 100) / 100, reasons: ordered(id) }))
    .sort((a, b) => b.score - a.score);
}

// ---------- adaptive level ----------

export const MIN_LEVEL = 1;
export const MAX_LEVEL = 10;
const START_LEVEL = 2;

/**
 * A staircase over the game's own history, oldest first: a well-played round (score 0.7 or
 * more) steps up, a quit steps down, anything else holds. Late at night the level is eased so a
 * break never turns into a challenge before sleep.
 */
export function levelFor(id: BreakId, history: BreakRecord[], hour: number): number {
  let level = START_LEVEL;
  const mine = history.filter((r) => r.game === id).slice(0, 20).reverse();
  for (const r of mine) {
    // A stop, or a round with nothing done (every stretch skipped), steps down.
    if (!r.completed || r.score === 0) level -= 1;
    else if ((r.score ?? 0) >= 0.7) level += 1;
    level = Math.max(MIN_LEVEL, Math.min(MAX_LEVEL, level));
  }
  if (lateNight(hour) && id !== 'breathe') level = Math.max(MIN_LEVEL, level - 2);
  return level;
}

// ---------- seeded randomness ----------

/** mulberry32: small, fast, good enough for layouts. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = <T>(r: () => number, xs: readonly T[]): T => xs[Math.floor(r() * xs.length)];

function shuffle<T>(r: () => number, xs: readonly T[]): T[] {
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// ---------- rounds ----------

/** A piece is a set of [row, col] cells from its top-left. */
export type Piece = [number, number][];

const PIECES_EASY: Piece[] = [
  [[0, 0]],
  [[0, 0], [0, 1]],
  [[0, 0], [1, 0]],
  [[0, 0], [0, 1], [0, 2]],
  [[0, 0], [1, 0], [1, 1]],
];
const PIECES_MID: Piece[] = [
  [[0, 0], [0, 1], [1, 0], [1, 1]],
  [[0, 0], [1, 0], [2, 0], [2, 1]],
  [[0, 0], [0, 1], [0, 2], [1, 1]],
  [[0, 0], [0, 1], [1, 1], [1, 2]],
  [[0, 0], [0, 1], [0, 2], [0, 3]],
];
const PIECES_HARD: Piece[] = [
  [[0, 0], [1, 0], [1, 1], [1, 2], [2, 2]],
  [[0, 1], [1, 0], [1, 1], [1, 2], [2, 1]],
  [[0, 0], [0, 1], [0, 2], [1, 0], [2, 0]],
];

export type OasisRound = {
  kind: 'oasis_blocks';
  seed: number;
  level: number;
  size: number;
  /** Rows or columns to clear to finish. */
  target: number;
  timeLimitS: number;
  /** Cells already filled at the start (sand), as [row, col]. */
  prefilled: [number, number][];
  /** The pieces offered, in order; the game deals them three at a time. */
  pieces: Piece[];
};

export type BreatheRound = {
  kind: 'breathe';
  seed: number;
  level: number;
  breaths: number;
  inhaleS: number;
  exhaleS: number;
};

export type Stretch = { id: string; holdS: number };
export type StretchRound = { kind: 'stretch'; seed: number; level: number; stretches: Stretch[] };

export type HiddenItem = { id: string; x: number; y: number; scale: number };
export type FindRound = {
  kind: 'find_suki';
  seed: number;
  level: number;
  timeLimitS: number;
  /** Scene layout: dunes (heights 0..1 across the width) and palms (x positions). */
  dunes: number[];
  palms: number[];
  /** What to find, in a 100 x 150 scene. Suki is always one of them. */
  items: HiddenItem[];
};

export type Round = OasisRound | BreatheRound | StretchRound | FindRound;

export const STRETCHES = [
  'neck_tilt',
  'shoulder_roll',
  'chest_open',
  'wrist_circles',
  'reach_up',
  'side_bend',
  'seated_twist',
  'calf_raise',
  'far_focus',
  'forward_fold',
] as const;

const FIND_ITEMS = ['palm', 'star', 'bird', 'lantern', 'jar', 'shell', 'moon'] as const;

/** A new round of a game at a level. `seed` makes it different every time. */
export function makeRound(id: BreakId, level: number, seed: number, ctx: Pick<BreakContext, 'hour' | 'history'>): Round {
  const r = rng(seed);
  const late = lateNight(ctx.hour);
  switch (id) {
    case 'oasis_blocks': {
      const size = level >= 8 ? 8 : level >= 4 ? 7 : 6;
      const pool = [...PIECES_EASY, ...(level >= 3 ? PIECES_MID : []), ...(level >= 7 ? PIECES_HARD : [])];
      const prefilled: [number, number][] = [];
      const fill = Math.min(size * 2, level * 2);
      const used = new Set<string>();
      while (prefilled.length < fill) {
        const cell: [number, number] = [Math.floor(r() * size), Math.floor(r() * size)];
        const k = cell.join(',');
        if (!used.has(k)) {
          used.add(k);
          prefilled.push(cell);
        }
      }
      return {
        kind: 'oasis_blocks',
        seed,
        level,
        size,
        target: Math.min(8, 2 + Math.floor(level / 2)),
        // About three minutes, the length the craving studies used.
        timeLimitS: 180,
        prefilled,
        pieces: Array.from({ length: 60 }, () => pick(r, pool)),
      };
    }
    case 'breathe':
      // Six breaths a minute (4 s in, 6 s out). A longer session at higher levels; 2 minutes max.
      return { kind: 'breathe', seed, level, breaths: Math.min(12, 5 + level), inhaleS: 4, exhaleS: 6 };
    case 'stretch': {
      // A fresh order every round; the seed changes each time, so the set rotates.
      const order = shuffle(r, STRETCHES);
      // Night: only gentle seated stretches.
      const gentle = late ? order.filter((s) => s !== 'calf_raise' && s !== 'forward_fold') : order;
      const holdS = Math.min(40, 20 + 5 * Math.floor(level / 3));
      return { kind: 'stretch', seed, level, stretches: gentle.slice(0, 3).map((s) => ({ id: s, holdS })) };
    }
    case 'find_suki': {
      const count = Math.min(7, 2 + Math.floor(level / 2));
      const scale = Math.max(0.6, 1 - level * 0.04);
      const ids = ['suki', ...shuffle(r, FIND_ITEMS).slice(0, count - 1)];
      const items: HiddenItem[] = [];
      for (const itemId of ids) {
        // Spread items out so none overlap (at least 18 units apart).
        for (let tries = 0; tries < 50; tries++) {
          const x = 10 + r() * 80;
          // Sky things sit in the sky band (above the dunes); everything else on the sand.
          const sky = itemId === 'moon' || itemId === 'star' || itemId === 'bird';
          const y = sky ? 10 + r() * 28 : 50 + r() * 90;
          if (items.every((o) => Math.hypot(o.x - x, o.y - y) >= 18)) {
            items.push({ id: itemId, x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, scale });
            break;
          }
        }
      }
      return {
        kind: 'find_suki',
        seed,
        level,
        timeLimitS: 60,
        dunes: Array.from({ length: 3 + Math.floor(r() * 3) }, () => Math.round((0.3 + r() * 0.5) * 100) / 100),
        palms: Array.from({ length: 1 + Math.floor(r() * 3) }, () => Math.round(r() * 100)),
        items,
      };
    }
  }
}
