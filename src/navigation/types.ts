import { createNavigationContainerRef, type NavigatorScreenParams } from '@react-navigation/native';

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
  /** Temporary: compares the classifiers. */
  Evals: undefined;
};

export const navigationRef = createNavigationContainerRef<RootParamList>();

export function resetTo(route: 'Setup' | 'Tabs') {
  if (navigationRef.isReady()) navigationRef.reset({ index: 0, routes: [{ name: route }] });
}
