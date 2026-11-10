import type { BaselineAnswers } from '../../db/settings';
import { baselineForPlan, habitsForGoals, isHabitsComplete, isReadinessComplete } from '../baseline';

const full: BaselineAnswers = {
  capturedAt: '2026-11-08',
  screenTimeHours: '2-3',
  scrollControl: 2,
  dailySteps: '5000-7499',
  sleepHours: '6-7',
  bedtime: '00_01',
  sleepQuality: 'fairly_bad',
  cigarettesPerDay: '6-10',
  fruitVegServings: '1-2',
  stage: 'preparation',
  motivation: 'identified',
  confidence: 3,
};

describe('isHabitsComplete', () => {
  it('needs every question for the chosen goals', () => {
    expect(isHabitsComplete({ sleepHours: '6-7', bedtime: '22_23' }, ['sleep'])).toBe(false);
    expect(isHabitsComplete({ sleepHours: '6-7', bedtime: '22_23', sleepQuality: 'very_good' }, ['sleep'])).toBe(true);
  });

  it('ignores questions for goals not chosen', () => {
    expect(isHabitsComplete({ dailySteps: '10000+' }, ['movement'])).toBe(true);
  });

  it('counts not sure as an answer', () => {
    expect(isHabitsComplete({ dailySteps: 'unsure' }, ['movement'])).toBe(true);
  });

  it('checks all goals when several are chosen', () => {
    expect(isHabitsComplete({ dailySteps: '10000+' }, ['movement', 'smoking'])).toBe(false);
  });
});

describe('isReadinessComplete', () => {
  it('needs stage, motivation and confidence', () => {
    expect(isReadinessComplete({ stage: 'action', motivation: 'external' })).toBe(false);
    expect(isReadinessComplete({ stage: 'action', motivation: 'external', confidence: 1 })).toBe(true);
  });
});

describe('habitsForGoals', () => {
  it('keeps only the fields of the given goals', () => {
    expect(habitsForGoals(full, ['smoking'])).toEqual({ cigarettesPerDay: '6-10' });
  });

  it('leaves out questions not answered yet', () => {
    expect(habitsForGoals({}, ['sleep', 'movement'])).toEqual({});
  });
});

describe('baselineForPlan', () => {
  it('passes null through', () => {
    expect(baselineForPlan(null, ['sleep'])).toBeNull();
  });

  it('stops sending answers for a goal the user dropped', () => {
    const sent = baselineForPlan(full, ['movement']);
    expect(sent).toEqual({
      capturedAt: '2026-11-08',
      dailySteps: '5000-7499',
      stage: 'preparation',
      motivation: 'identified',
      confidence: 3,
    });
    expect(sent).not.toHaveProperty('cigarettesPerDay');
  });

  it('drops not sure', () => {
    const sent = baselineForPlan({ ...full, dailySteps: 'unsure' }, ['movement']);
    expect(sent).not.toHaveProperty('dailySteps');
    expect(sent).toHaveProperty('stage', 'preparation');
  });

  it('is null when nothing useful is left', () => {
    expect(baselineForPlan({ capturedAt: '2026-11-08', dailySteps: 'unsure' }, ['movement'])).toBeNull();
    expect(baselineForPlan({ capturedAt: '2026-11-08', cigarettesPerDay: '1-5' }, ['sleep'])).toBeNull();
  });

  it('sends habit answers alone when readiness was skipped', () => {
    expect(baselineForPlan({ capturedAt: '2026-11-08', cigarettesPerDay: '31+' }, ['smoking'])).toEqual({
      capturedAt: '2026-11-08',
      cigarettesPerDay: '31+',
    });
  });

  it('does not change the stored answers', () => {
    const stored: BaselineAnswers = { capturedAt: '2026-11-08', dailySteps: 'unsure', stage: 'action' };
    baselineForPlan(stored, ['movement']);
    expect(stored.dailySteps).toBe('unsure');
  });
});
