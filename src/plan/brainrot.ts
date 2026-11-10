import type { DailyAggregate } from '../../modules/accessibility-reader';
import { config } from '../config';
import type { Settings } from '../db/settings';

/** The plan sets the brainrot box limit within these bounds; offline the .env default is used. */
export const BRAINROT_LIMIT_MIN = 5;
export const BRAINROT_LIMIT_MAX = 20;

export function clampBrainrotLimit(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  return Math.min(BRAINROT_LIMIT_MAX, Math.max(BRAINROT_LIMIT_MIN, Math.round(value)));
}

/** Minutes of brainrot in one session before the box opens: the plan's value, else .env. */
export function effectiveBrainrotLimit(settings: Pick<Settings, 'brainrotLimitMin'>): number {
  return settings.brainrotLimitMin ?? config.nudgeThresholds.brainrot;
}

/**
 * Minutes that count toward the brainrot level on a day: brainrot or AI-made videos, each once.
 * Days stored before the AI rule have no `rot` total, so their brainrot minutes are used.
 */
export function rotMinutes(agg: DailyAggregate | undefined): number {
  if (!agg) return 0;
  return agg.flags?.rot?.minutes ?? agg.toneMinutes?.brainrot ?? 0;
}
