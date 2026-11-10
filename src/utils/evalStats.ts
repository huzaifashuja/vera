import type { ClassifierId, EvalRow } from '../../modules/accessibility-reader';

/** Temporary, for the Evals screen. */

export type Spread = { typical: number; slowest: number } | null;

export type ClassifierSummary = {
  reels: number;
  /** Videos the classifier itself decided. In Rules mode that is every video. */
  decided: number;
  failed: number;
  dropped: number;
  notReady: number;
  /** Skimmed, seen before or clear signals: decided before the model was needed. */
  other: number;
  loads: number;
  load: Spread;
  encode: Spread;
  inference: Spread;
  total: Spread;
};

function median(sorted: number[]): number {
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function spread(values: (number | null)[]): Spread {
  const known = values.filter((v): v is number => v != null).sort((a, b) => a - b);
  return known.length === 0 ? null : { typical: median(known), slowest: known[known.length - 1] };
}

export function summarize(rows: EvalRow[], classifier: ClassifierId): ClassifierSummary {
  const mine = rows.filter((r) => r.classifier === classifier);
  const count = (gate: string) => mine.filter((r) => r.gate === gate).length;
  const notReady = count('not_ready');
  // Only real model calls count, so instant decisions cannot make a model look fast.
  const decided = classifier === 'rules' ? mine.filter((r) => r.gate !== 'not_ready') : mine.filter((r) => r.gate === 'model');
  const failed = count('model_failed');
  const dropped = count('dropped');
  const loaded = decided.filter((r) => (r.loadMs ?? 0) > 0);
  return {
    reels: mine.length,
    decided: decided.length,
    failed,
    dropped,
    notReady,
    other: classifier === 'rules' ? 0 : mine.length - decided.length - failed - dropped - notReady,
    loads: loaded.length,
    load: spread(loaded.map((r) => r.loadMs)),
    encode: spread(decided.map((r) => r.encodeMs)),
    inference: spread(decided.map((r) => r.inferenceMs)),
    total: spread(decided.map((r) => r.totalMs)),
  };
}

export function formatMs(ms: number | null | undefined): string {
  if (ms == null) return '';
  if (ms < 10) return `${ms.toFixed(1)} ms`;
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(1)} s`;
}
