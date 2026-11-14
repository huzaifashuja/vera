import type { Round } from './engine';

/**
 * The contract every break game implements. BreakScreen (src/screens/breaks/BreakScreen.tsx)
 * builds the round from the engine (level from the user's history, a fresh seed every time),
 * renders the game, times it and stores the result; the game only plays the round it is given.
 */
export type GameResult = {
  /** True when the round was played to its end (target reached, time up, or all steps done). */
  completed: boolean;
  /** 0..1: rows cleared of the target, items found, breaths or stretches done. */
  score: number | null;
};

export type GameProps<R extends Round> = {
  round: R;
  /** Call once when the round ends by itself. */
  onFinish: (result: GameResult) => void;
  /**
   * Optional: report progress (0..1) as the round goes, so a stopped round can still say how far
   * it got ("2 of 3 done") and count toward the level.
   */
  onProgress?: (score: number) => void;
};
