import { breaks as s, listText } from '../../i18n/breaks';
import type { BreakId } from '../catalog';
import { levelFor, type BreakRecord, type BreatheRound, type Round, type Suggestion } from '../engine';

/**
 * Pure helpers for the break screens: turning engine output into words, the breathing timeline
 * and the stretch countdown. No React, no I/O, so they are tested directly.
 */

/** One reason from suggestBreaks as a sentence, with its measured number. */
export function reasonText(r: Suggestion['reasons'][number]): string {
  return s.reasons[r.key](r.value);
}

/** Done and total units for a round's 0..1 score, or null when there is no score. */
export function scoreCount(round: Round, score: number | null): { done: number; total: number } | null {
  if (score == null || !Number.isFinite(score)) return null;
  const total =
    round.kind === 'oasis_blocks'
      ? round.target
      : round.kind === 'breathe'
        ? round.breaths
        : round.kind === 'stretch'
          ? round.stretches.length
          : round.items.length;
  if (total <= 0) return null;
  const done = Math.round(Math.max(0, Math.min(1, score)) * total);
  return { done, total };
}

/** "Cleared 4 of 5 rows". Null when there is nothing to count, so a zero is never shown. */
export function scoreLine(round: Round, score: number | null): string | null {
  const c = scoreCount(round, score);
  if (!c || c.done === 0) return null;
  return s.result.score[round.kind](c.done, c.total);
}

export type LevelChange = 'harder' | 'longer' | 'gentler' | 'same';

/**
 * The level the next round will be at, given this round's record, and how to say it. Breathe
 * and stretch grow longer rather than harder.
 */
export function nextLevel(
  id: BreakId,
  level: number,
  history: BreakRecord[],
  record: BreakRecord,
  hour: number,
): { next: number; change: LevelChange } {
  const next = levelFor(id, [record, ...history], hour);
  const change: LevelChange =
    next > level ? (id === 'breathe' || id === 'stretch' ? 'longer' : 'harder') : next < level ? 'gentler' : 'same';
  return { next, change };
}

/** What this round asks for, in one sentence, from the round itself (the intro screen). */
export function roundGoal(round: Round): string {
  const g = s.intro.goal;
  switch (round.kind) {
    case 'oasis_blocks':
      return g.oasis_blocks(round.target, durationText(round.timeLimitS));
    case 'find_suki':
      return g.find_suki(round.items.length, durationText(round.timeLimitS));
    case 'breathe':
      return g.breathe(round.breaths, round.inhaleS, round.exhaleS, durationText(Math.round(breatheTotalMs(round) / 1000)));
    case 'stretch': {
      const items = s.stretch.items as Record<string, { name: string } | undefined>;
      const names = round.stretches.map((st) => (items[st.id]?.name ?? st.id).toLowerCase());
      return g.stretch(names.length, round.stretches[0]?.holdS ?? 0, listText(names));
    }
  }
}

/** "1 minute 40 seconds". */
export function durationText(totalS: number): string {
  const sec = Math.max(0, Math.round(totalS));
  return s.result.time(Math.floor(sec / 60), sec % 60);
}

/** A warm one-liner for the result, varied by the round's seed. */
export function resultLine(id: BreakId, completed: boolean, seed: number): string {
  const lines = completed ? s.result.done[id] : s.result.quit;
  return lines[Math.abs(Math.floor(seed)) % lines.length];
}

// ---------- breathing timeline ----------

/** A short settle-in before the first breath. */
export const BREATHE_LEAD_MS = 3000;

export type BreathPhase = 'ready' | 'in' | 'out' | 'done';

export type BreathState = {
  phase: BreathPhase;
  /** 1-based breath number (0 while getting ready). */
  breath: number;
  /** Milliseconds left in this phase. */
  phaseLeftMs: number;
  /** Full length of this phase. */
  phaseMs: number;
};

/** Where the breathing round is after `elapsedMs`, measured from the start (lead-in included). */
export function breathAt(round: Pick<BreatheRound, 'breaths' | 'inhaleS' | 'exhaleS'>, elapsedMs: number): BreathState {
  const t = Math.max(0, elapsedMs);
  if (t < BREATHE_LEAD_MS) return { phase: 'ready', breath: 0, phaseLeftMs: BREATHE_LEAD_MS - t, phaseMs: BREATHE_LEAD_MS };
  const inMs = round.inhaleS * 1000;
  const outMs = round.exhaleS * 1000;
  const cycle = inMs + outMs;
  const into = t - BREATHE_LEAD_MS;
  const index = Math.floor(into / cycle);
  if (index >= round.breaths || cycle <= 0) return { phase: 'done', breath: round.breaths, phaseLeftMs: 0, phaseMs: 0 };
  const inCycle = into - index * cycle;
  if (inCycle < inMs) return { phase: 'in', breath: index + 1, phaseLeftMs: inMs - inCycle, phaseMs: inMs };
  return { phase: 'out', breath: index + 1, phaseLeftMs: cycle - inCycle, phaseMs: outMs };
}

/** Total length of a breathing round in ms, lead-in included. */
export function breatheTotalMs(round: Pick<BreatheRound, 'breaths' | 'inhaleS' | 'exhaleS'>): number {
  return BREATHE_LEAD_MS + round.breaths * (round.inhaleS + round.exhaleS) * 1000;
}

// ---------- stretch countdown ----------

/** Seconds to get into position before a hold starts. */
export const STRETCH_READY_MS = 3000;
/** How long "Nicely done" shows before the next stretch. */
export const STRETCH_REST_MS = 1800;

/** Stretches done on one side and then the other, which get a "switch sides" cue halfway. */
export const SIDED_STRETCHES: ReadonlySet<string> = new Set(['neck_tilt', 'wrist_circles', 'side_bend', 'seated_twist']);

/** Whole seconds left in a hold (rounded up, so it reads 30 at the start and 1 at the end). */
export function holdLeftS(holdS: number, elapsedMs: number): number {
  return Math.max(0, Math.ceil((holdS * 1000 - Math.max(0, elapsedMs)) / 1000));
}

/** Score for a stretch round: the share of stretches held to the end. */
export function stretchScore(done: number, total: number): number {
  return total > 0 ? Math.max(0, Math.min(1, done / total)) : 0;
}
