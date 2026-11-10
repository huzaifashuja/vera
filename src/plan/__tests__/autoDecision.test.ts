import { decideAuto, type MeasurableRow } from '../autoDecision';
import { evaluateTarget } from '../targets';

const NOW = 1_000_000;
const DAY_END = 900_000;

const row = (over: Partial<MeasurableRow>): MeasurableRow => ({
  id: 'a',
  day: '2026-11-09',
  metric: 'steps',
  target: 5000,
  done_at: null,
  auto_done: 0,
  user_set: 0,
  ...over,
});

describe('evaluateTarget', () => {
  it('meets an at-least target as soon as it is reached', () => {
    expect(evaluateTarget('steps', 5000, 5000, false)).toBe('met');
    expect(evaluateTarget('steps', 5000, 4999, false)).toBe('pending');
    expect(evaluateTarget('steps', 5000, 4999, true)).toBe('missed');
  });

  it('meets an at-most target only when the day is over', () => {
    expect(evaluateTarget('screen_time_minutes', 360, 200, false)).toBe('pending');
    expect(evaluateTarget('screen_time_minutes', 360, 360, true)).toBe('met');
    expect(evaluateTarget('short_video_minutes', 60, 61, false)).toBe('missed');
  });

  it('is unknown without data', () => {
    expect(evaluateTarget('steps', 5000, null, true)).toBe('unknown');
  });
});

describe('decideAuto', () => {
  it('ticks a reached steps target now', () => {
    expect(decideAuto(row({}), 5200, NOW, DAY_END, 0)).toEqual({ measured: 5200, settled: false, doneAt: NOW });
  });

  it('ticks a met screen time target on its own day once the day is over', () => {
    const r = row({ metric: 'screen_time_minutes', target: 360 });
    expect(decideAuto(r, 300, NOW, DAY_END, 1)).toEqual({ measured: 300, settled: true, doneAt: DAY_END });
  });

  it('does not tick an at-most target during the day', () => {
    const r = row({ metric: 'short_video_minutes', target: 60 });
    expect(decideAuto(r, 30, NOW, DAY_END, 0)).toEqual({ measured: 30, settled: false });
  });

  it('records a missed target without ticking it', () => {
    expect(decideAuto(row({}), 3000, NOW, DAY_END, 1)).toEqual({ measured: 3000, settled: true });
  });

  it('never changes the user own tick', () => {
    expect(decideAuto(row({ done_at: 5 }), 100, NOW, DAY_END, 1)).toEqual({ measured: 100, settled: true });
  });

  it('does not tick again after the user unticked it', () => {
    expect(decideAuto(row({ user_set: 1 }), 9000, NOW, DAY_END, 0)).toEqual({ measured: 9000, settled: false });
  });

  it('waits for late data, then settles', () => {
    expect(decideAuto(row({}), null, NOW, DAY_END, 1)).toEqual({ measured: null, settled: false });
    expect(decideAuto(row({}), null, NOW, DAY_END, 3)).toEqual({ measured: null, settled: true });
  });

  it('ignores actions without a valid target', () => {
    expect(decideAuto(row({ metric: null }), 10, NOW, DAY_END, 0)).toBeNull();
    expect(decideAuto(row({ metric: 'calories' }), 10, NOW, DAY_END, 0)).toBeNull();
  });
});
