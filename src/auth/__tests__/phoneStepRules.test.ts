import { nextStep, PHONE_STEPS, stepNeeded, type PhoneState } from '../phoneStepRules';

const done: PhoneState = { faithAnswered: true, permissionsAll: true, modelReady: true, appsAllOn: true, restoring: true };

describe('phone setup steps after logging back in', () => {
  test('nothing left to do: straight to Today', () => {
    expect(nextStep(null, done)).toBeNull();
    for (const step of PHONE_STEPS) expect(stepNeeded(step, done)).toBe(false);
  });

  test('only the steps that still need the user are shown, in order', () => {
    expect(nextStep(null, { ...done, faithAnswered: false })).toBe('Faith');
    expect(nextStep(null, { ...done, permissionsAll: false })).toBe('Permissions');
    expect(nextStep(null, { ...done, modelReady: false })).toBe('Model');
    expect(nextStep(null, { ...done, appsAllOn: false })).toBe('Apps');
    const two = { ...done, faithAnswered: false, modelReady: false };
    expect(nextStep(null, two)).toBe('Faith');
    expect(nextStep('Faith', two)).toBe('Model');
    expect(nextStep('Model', two)).toBeNull();
  });
});

describe('first setup', () => {
  const fresh: PhoneState = { faithAnswered: false, permissionsAll: false, modelReady: false, appsAllOn: true, restoring: false };

  test('every step is shown, the apps too even when all are on', () => {
    expect(nextStep(null, fresh)).toBe('Faith');
    expect(nextStep('Faith', fresh)).toBe('Permissions');
    expect(nextStep('Permissions', fresh)).toBe('Model');
    expect(nextStep('Model', fresh)).toBe('Apps');
    expect(nextStep('Apps', fresh)).toBeNull();
  });

  test('a model already on the phone and permissions already given are skipped', () => {
    expect(nextStep('Faith', { ...fresh, permissionsAll: true, modelReady: true })).toBe('Apps');
  });
});
