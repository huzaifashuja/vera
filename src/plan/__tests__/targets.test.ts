import { planToNewActions } from '../starterPlan';
import { evaluateTarget, targetFromTitle } from '../targets';

describe('targetFromTitle: a target the title states', () => {
  test('steps on a movement task', () => {
    expect(targetFromTitle('Walk 1,500 steps today', 'movement')).toEqual({ metric: 'steps', value: 1500 });
    expect(targetFromTitle('Reach 6000 steps before dinner', 'movement')).toEqual({ metric: 'steps', value: 6000 });
    expect(targetFromTitle('Get to 7.5k steps', 'movement')).toEqual({ metric: 'steps', value: 7500 });
    expect(targetFromTitle('Walk 10 000 steps', 'movement')).toEqual({ metric: 'steps', value: 10000 });
  });

  test('whole-phone screen time and the three video apps', () => {
    expect(targetFromTitle('Keep screen time under 7 hours', 'screen_time')).toEqual({ metric: 'screen_time_minutes', value: 420 });
    expect(targetFromTitle('Keep your phone use below 5 h 30 min today', 'screen_time')).toEqual({
      metric: 'screen_time_minutes',
      value: 330,
    });
    expect(targetFromTitle('Stay under 90 minutes on Instagram, YouTube and TikTok', 'screen_time')).toEqual({
      metric: 'short_video_minutes',
      value: 90,
    });
    expect(targetFromTitle('Keep scrolling to less than 2 hours', 'screen_time')).toEqual({ metric: 'short_video_minutes', value: 120 });
  });

  test('nothing measurable, the wrong behaviour, or out of range', () => {
    expect(targetFromTitle('Take a 5-minute indoor walking break', 'movement')).toBeNull();
    expect(targetFromTitle('Pause for one breath before opening Instagram', 'screen_time')).toBeNull();
    expect(targetFromTitle('Walk 1,500 steps today', 'sleep')).toBeNull();
    expect(targetFromTitle('Add 200 steps after lunch', 'movement')).toBeNull();
    expect(targetFromTitle('Read for under 20 minutes', 'screen_time')).toBeNull();
  });
});

describe('planToNewActions', () => {
  const base = { why: '', minutes: 10, technique: '', method: 'self_monitoring' };
  test('keeps the plan target, and fills one the title states', () => {
    const rows = planToNewActions('2026-11-15', {
      actions: [
        { ...base, id: 'a', title: 'Walk 1,500 steps today', behavior: 'movement' },
        { ...base, id: 'b', title: 'Walk 6,000 steps today', behavior: 'movement', target: { metric: 'steps', value: 6000 } },
        { ...base, id: 'c', title: 'Keep screen time under 7 hours', behavior: 'screen_time' },
        { ...base, id: 'd', title: 'Charge your phone outside the bedroom', behavior: 'sleep' },
      ],
      note: '',
    } as never);
    expect(rows.map((r) => [r.metric, r.target])).toEqual([
      ['steps', 1500],
      ['steps', 6000],
      ['screen_time_minutes', 420],
      [null, null],
    ]);
  });
});

describe('end of day', () => {
  test('a screen time limit is met only once the day is over; steps as soon as reached', () => {
    expect(evaluateTarget('screen_time_minutes', 420, 300, false)).toBe('pending');
    expect(evaluateTarget('screen_time_minutes', 420, 300, true)).toBe('met');
    expect(evaluateTarget('screen_time_minutes', 420, 450, false)).toBe('missed');
    expect(evaluateTarget('steps', 1500, 150, false)).toBe('pending');
    expect(evaluateTarget('steps', 1500, 1600, false)).toBe('met');
    expect(evaluateTarget('steps', 1500, null, true)).toBe('unknown');
  });
});
