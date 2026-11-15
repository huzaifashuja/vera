import type { BaselineAnswers, Behavior } from '../db/settings';

export type HabitField =
  | 'screenTimeHours'
  | 'scrollControl'
  | 'dailySteps'
  | 'sleepHours'
  | 'bedtime'
  | 'sleepQuality'
  | 'cigarettesPerDay'
  | 'fruitVegServings';

export type HabitAnswers = Partial<Pick<BaselineAnswers, HabitField>>;

/** Which habit questions each goal asks. */
export const HABIT_FIELDS: Record<Behavior, HabitField[]> = {
  screen_time: ['screenTimeHours', 'scrollControl'],
  movement: ['dailySteps'],
  sleep: ['sleepHours', 'bedtime', 'sleepQuality'],
  smoking: ['cigarettesPerDay'],
  nutrition: ['fruitVegServings'],
};

/** The answers that belong to these goals, leaving out everything else. */
export function habitsForGoals(answers: HabitAnswers, goals: Behavior[]): HabitAnswers {
  const out: Record<string, unknown> = {};
  for (const goal of goals) {
    for (const field of HABIT_FIELDS[goal]) {
      if (answers[field] !== undefined) out[field] = answers[field];
    }
  }
  return out as HabitAnswers;
}

export function isHabitsComplete(answers: HabitAnswers, goals: Behavior[]): boolean {
  return goals.every((goal) => HABIT_FIELDS[goal].every((field) => answers[field] !== undefined));
}

export function isReadinessComplete(answers: Pick<BaselineAnswers, 'stage' | 'motivation' | 'confidence'>): boolean {
  return answers.stage !== undefined && answers.motivation !== undefined && answers.confidence !== undefined;
}

/**
 * True when every setup question for these goals and all three readiness questions are answered.
 * The questionnaire cannot be skipped; an account set up by an older build that allowed skipping
 * answers it again on its next login.
 */
export function isQuestionnaireComplete(baseline: BaselineAnswers | null | undefined, goals: Behavior[]): boolean {
  if (!baseline || goals.length === 0) return false;
  return isHabitsComplete(baseline, goals) && isReadinessComplete(baseline);
}

/**
 * What may leave the phone for the plan: only answers for the user's current goals, so a goal
 * they dropped stops being sent. "Not sure" carries nothing useful. Null when nothing is left.
 */
export function baselineForPlan(baseline: BaselineAnswers | null, goals: Behavior[]): BaselineAnswers | null {
  if (!baseline) return null;
  const { capturedAt, stage, motivation, confidence } = baseline;
  const habits = habitsForGoals(baseline, goals);
  if (habits.dailySteps === 'unsure') delete habits.dailySteps;
  const readiness = {
    ...(stage !== undefined && { stage }),
    ...(motivation !== undefined && { motivation }),
    ...(confidence !== undefined && { confidence }),
  };
  if (Object.keys(habits).length === 0 && Object.keys(readiness).length === 0) return null;
  return { capturedAt, ...habits, ...readiness };
}
