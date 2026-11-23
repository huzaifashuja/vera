import { BREAK_IDS, type BreakId } from '../breaks/catalog';
import type { BreakTrigger, StoredBreak } from '../db/breaks';

/**
 * How a stored break maps to its `break_sessions` row in Firestore and back. Pure, unit tested
 * (src/sync/__tests__/breaksMap.test.ts).
 */

export type BreakCloudRow = {
  started_at: number;
  game: string;
  duration_s: number;
  completed: boolean;
  level: number;
  score: number | null;
  trigger: string | null;
};

const TRIGGERS: readonly BreakTrigger[] = ['box', 'notification', 'today', 'tab'];

export function breakToCloud(b: StoredBreak): BreakCloudRow {
  return {
    started_at: b.startedAt,
    game: b.game,
    duration_s: Math.max(0, Math.round(b.durationS)),
    completed: b.completed,
    level: b.level,
    score: b.score,
    trigger: b.trigger,
  };
}

const num = (v: unknown): number | null => {
  const n = typeof v === 'string' ? Number(v) : v;
  return typeof n === 'number' && Number.isFinite(n) ? n : null;
};

/** A row read back from Firestore, checked field by field; null when it cannot be a break. */
export function breakFromCloud(r: Record<string, unknown>): StoredBreak | null {
  const startedAt = num(r.started_at);
  const level = num(r.level);
  if (startedAt == null || level == null || !(BREAK_IDS as string[]).includes(r.game as string)) return null;
  const score = num(r.score);
  return {
    game: r.game as BreakId,
    startedAt,
    durationS: Math.max(0, num(r.duration_s) ?? 0),
    completed: r.completed === true,
    level: Math.round(level),
    score: score == null ? null : Math.min(1, Math.max(0, score)),
    trigger: (TRIGGERS as string[]).includes(r.trigger as string) ? (r.trigger as BreakTrigger) : null,
  };
}
