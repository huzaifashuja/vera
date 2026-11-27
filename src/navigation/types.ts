import { createNavigationContainerRef, type NavigatorScreenParams } from '@react-navigation/native';

import type { Entry } from '../agent/types';
import type { BreakId } from '../breaks/catalog';
import type { BreakTrigger } from '../db/breaks';
import type { HabitAnswers } from '../plan/baseline';

/** Before an account exists: the welcome, then Create account or Log in. */
export type AuthParamList = {
  Welcome: undefined;
  SignUp: undefined;
  LogIn: undefined;
};

export type SetupParamList = {
  Goals: undefined;
  Baseline: undefined;
  Readiness: { habits: HabitAnswers };
  /** Optional: the daily Quran verse preference (src/faith). */
  Faith: undefined;
  /** Optional: someone the user trusts, offered by Lumi in a crisis (src/support, phone only). */
  Support: undefined;
  Model: undefined;
  Permissions: undefined;
  Apps: undefined;
};

export type TabParamList = {
  Today: undefined;
  Insights: undefined;
  Feed: undefined;
  /** The games hub as a tab (the same screen as the Breaks route, without the close button). */
  BreaksTab: undefined;
  Settings: undefined;
};

export type RootParamList = {
  Auth: NavigatorScreenParams<AuthParamList> | undefined;
  Setup: NavigatorScreenParams<SetupParamList> | undefined;
  Tabs: NavigatorScreenParams<TabParamList> | undefined;
  EditGoals: undefined;
  /** Capture status, model picker and recent captures (opened from Settings). */
  Capture: undefined;
  /** Lumi suggests a break (src/screens/breaks). */
  Breaks: { trigger?: BreakTrigger } | undefined;
  /** One break game, its round built fresh by the engine. */
  Break: { id: BreakId; trigger?: BreakTrigger };
  /**
   * Lumi's chat (src/screens/lumi), opened over any screen; [entry] shapes Lumi's first message,
   * [prompt] is sent once as the user's message on open, [focus] raises the keyboard.
   */
  Lumi: { entry?: Entry; prompt?: string; focus?: boolean } | undefined;
  /** Settings > Support: add, edit or remove someone you trust (src/screens/support). */
  SupportContact: undefined;
  /** Temporary: compares the classifiers. */
  Evals: undefined;
};

export const navigationRef = createNavigationContainerRef<RootParamList>();

/** Starts a fresh history at [route]. For Setup, [screen] picks where it starts (default Goals). */
export function resetTo(route: 'Auth' | 'Setup' | 'Tabs', screen?: keyof SetupParamList) {
  if (!navigationRef.isReady()) return;
  const target = route === 'Setup' && screen ? { name: route, params: { screen } } : { name: route };
  navigationRef.reset({ index: 0, routes: [target as never] });
}
