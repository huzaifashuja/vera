import { createNavigationContainerRef, type NavigatorScreenParams } from '@react-navigation/native';

import type { BreakId } from '../breaks/catalog';
import type { BreakTrigger } from '../db/breaks';
import type { HabitAnswers } from '../plan/baseline';

export type SetupParamList = {
  Welcome: undefined;
  Goals: undefined;
  Baseline: undefined;
  Readiness: { habits: HabitAnswers };
  Model: undefined;
  Permissions: undefined;
  Apps: undefined;
};

export type TabParamList = {
  Today: undefined;
  Insights: undefined;
  Feed: undefined;
  Settings: undefined;
};

export type RootParamList = {
  Setup: NavigatorScreenParams<SetupParamList> | undefined;
  Tabs: NavigatorScreenParams<TabParamList> | undefined;
  EditGoals: undefined;
  /** Capture status, model picker and recent captures (opened from Settings). */
  Capture: undefined;
  /** Suki suggests a break (src/screens/breaks). */
  Breaks: { trigger?: BreakTrigger } | undefined;
  /** One break game, its round built fresh by the engine. */
  Break: { id: BreakId; trigger?: BreakTrigger };
  /** Temporary: compares the classifiers. */
  Evals: undefined;
};

export const navigationRef = createNavigationContainerRef<RootParamList>();

export function resetTo(route: 'Setup' | 'Tabs') {
  if (navigationRef.isReady()) navigationRef.reset({ index: 0, routes: [{ name: route }] });
}
