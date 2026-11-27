/**
 * When each phone setup step still needs the user. Pure, unit tested
 * (src/auth/__tests__/phoneStepRules.test.ts); the screens use it through src/auth/phoneSteps.ts.
 */

export type PhoneStep = 'Faith' | 'Support' | 'Permissions' | 'Model' | 'Apps';
export const PHONE_STEPS: readonly PhoneStep[] = ['Faith', 'Support', 'Permissions', 'Model', 'Apps'];

export type PhoneState = {
  faithAnswered: boolean;
  /** The optional "someone you trust" step was answered on this phone (saved or "Not now"). */
  supportAnswered: boolean;
  permissionsAll: boolean;
  modelReady: boolean;
  appsAllOn: boolean;
  /** Logging back in to an account whose setup was finished before. */
  restoring: boolean;
};

/** Whether a step still needs the user. Pure, unit tested. */
export function stepNeeded(step: PhoneStep, s: PhoneState): boolean {
  switch (step) {
    case 'Faith':
      return !s.faithAnswered;
    case 'Support':
      return !s.supportAnswered;
    case 'Permissions':
      return !s.permissionsAll;
    case 'Model':
      return !s.modelReady;
    case 'Apps':
      return !(s.restoring && s.appsAllOn);
  }
}

/** The next step after [after] (or the first, for null) that needs the user, or null when done. */
export function nextStep(after: PhoneStep | null, s: PhoneState): PhoneStep | null {
  const start = after == null ? 0 : PHONE_STEPS.indexOf(after) + 1;
  for (const step of PHONE_STEPS.slice(start)) if (stepNeeded(step, s)) return step;
  return null;
}
