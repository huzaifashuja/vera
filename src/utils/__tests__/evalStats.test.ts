import type { EvalRow } from '../../../modules/accessibility-reader';
import { formatMs, summarize } from '../evalStats';

const row = (over: Partial<EvalRow>): EvalRow => ({
  id: 1,
  app: 'tiktok',
  startTs: 0,
  dwellMs: 5000,
  classifier: 'smolvlm',
  model: 'smolvlm2',
  backend: 'cpu',
  frames: 1,
  gate: 'model',
  brainrot: false,
  ai: false,
  pBrainrot: null,
  pAi: null,
  raw: null,
  queuedMs: 0,
  loadMs: 0,
  encodeMs: null,
  inferenceMs: 1000,
  totalMs: 1000,
  caption: '',
  ...over,
});

describe('summarize', () => {
  it('only counts real model calls in the timings', () => {
    const s = summarize(
      [row({ inferenceMs: 2000, totalMs: 2000 }), row({ gate: 'glance', inferenceMs: 0.1, totalMs: 0.1, loadMs: null })],
      'smolvlm',
    );
    expect(s.reels).toBe(2);
    expect(s.decided).toBe(1);
    expect(s.other).toBe(1);
    expect(s.total).toEqual({ typical: 2000, slowest: 2000 });
  });

  it('counts model loads separately from warm reels', () => {
    const s = summarize(
      [row({ loadMs: 40000, totalMs: 42000 }), row({ loadMs: 0, totalMs: 2000 }), row({ loadMs: 0, totalMs: 2000 })],
      'smolvlm',
    );
    expect(s.loads).toBe(1);
    expect(s.load).toEqual({ typical: 40000, slowest: 40000 });
    expect(s.total).toEqual({ typical: 2000, slowest: 42000 });
  });

  it('keeps failures, drops and model-not-ready out of decided', () => {
    const s = summarize(
      [row({ gate: 'model_failed' }), row({ gate: 'dropped' }), row({ gate: 'not_ready' })],
      'smolvlm',
    );
    expect(s).toMatchObject({ decided: 0, failed: 1, dropped: 1, notReady: 1, other: 0, total: null });
  });

  it('counts every video as decided in Rules mode', () => {
    const s = summarize([row({ classifier: 'rules', gate: 'rules' }), row({ classifier: 'rules', gate: 'signals' })], 'rules');
    expect(s.decided).toBe(2);
    expect(s.other).toBe(0);
  });

  it('takes the middle of an even number of values', () => {
    const s = summarize([row({ totalMs: 1000 }), row({ totalMs: 3000 })], 'smolvlm');
    expect(s.total?.typical).toBe(2000);
  });

  it('ignores other classifiers', () => {
    expect(summarize([row({ classifier: 'rules' })], 'smolvlm').reels).toBe(0);
  });
});

describe('formatMs', () => {
  it('shows small, medium and large times', () => {
    expect(formatMs(0.42)).toBe('0.4 ms');
    expect(formatMs(230.4)).toBe('230 ms');
    expect(formatMs(4210)).toBe('4.2 s');
    expect(formatMs(null)).toBe('');
  });
});
