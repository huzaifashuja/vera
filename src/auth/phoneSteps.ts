import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useCallback, useState } from 'react';

import AccessibilityReader from '../../modules/accessibility-reader';
import { hasSetting, kvGet, kvSet } from '../db/settings';
import { sosAnswered } from '../support/contact';
import { getAvailability, getGrantedTypes } from '../health';
import { checkNotifications } from '../native/usePermissions';
import { resetTo, type SetupParamList } from '../navigation/types';
import { nextStep, type PhoneState, type PhoneStep } from './phoneStepRules';
import { useApp } from '../state/AppState';

/**
 * The setup steps that belong to the phone: the verse choice, permissions, the model and the
 * apps. Each is shown only when it still needs the user, so logging back in does not walk
 * through screens that are already done:
 *
 *   Faith        until the verse question was answered on this phone (remembered per account)
 *   Support      until the optional "someone you trust" contact was saved or skipped (same)
 *   Permissions  until every permission is allowed (Health Connect counts once any type is)
 *   Model        until Gemini Nano is downloaded, or the phone cannot run it
 *   Apps         always on first setup; after logging back in only when an app is switched off
 */

export { nextStep, PHONE_STEPS, stepNeeded, type PhoneState, type PhoneStep } from './phoneStepRules';

const RESTORING_KEY = 'setup_restoring';

/** Marks the phone steps as a return to a finished account (cleared when setup finishes). */
export async function setRestoring(on: boolean): Promise<void> {
  await kvSet(RESTORING_KEY, on ? '1' : '0');
}

async function safe<T>(task: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await task();
  } catch {
    return fallback;
  }
}

/** Reads the phone's current state for the steps above. */
export async function readPhoneState(): Promise<PhoneState> {
  const [faithAnswered, supportAnswered, accessibility, usage, notifications, battery, healthAvailability, granted, model, apps, restoring] =
    await Promise.all([
      safe(() => hasSetting('faithVerse'), false),
      safe(() => sosAnswered(), false),
      safe(() => AccessibilityReader.isServiceEnabled(), false),
      safe(() => AccessibilityReader.hasUsageAccess(), false),
      checkNotifications(),
      safe(() => AccessibilityReader.isIgnoringBatteryOptimizations(), false),
      getAvailability(),
      getGrantedTypes(),
      safe(() => AccessibilityReader.getPackStatus('nano'), null),
      safe(() => AccessibilityReader.getAppSettings(), null),
      safe(() => kvGet(RESTORING_KEY), null),
    ]);
  // Health Connect counts as done once any type is allowed, or when this phone has none to give.
  const health = healthAvailability !== 'available' || Object.values(granted).some(Boolean);
  return {
    faithAnswered,
    supportAnswered,
    permissionsAll: accessibility && usage && notifications && battery && health,
    modelReady: model?.state === 'ready' || model?.state === 'unsupported',
    appsAllOn: !!apps && Object.values(apps.apps).every(Boolean),
    restoring: restoring === '1',
  };
}

/**
 * Moves through the phone steps from a setup screen: to the next one that needs the user, or,
 * when none is left, finishes setup and opens Today.
 */
export function usePhoneSetup() {
  const navigation = useNavigation<NativeStackNavigationProp<SetupParamList>>();
  const { update, runCycle } = useApp();
  const [busy, setBusy] = useState(false);

  const finish = useCallback(async () => {
    await update('onboardingDone', true);
    await setRestoring(false);
    resetTo('Tabs');
    void runCycle();
  }, [update, runCycle]);

  const next = useCallback(
    async (after: PhoneStep | null) => {
      setBusy(true);
      try {
        const step = nextStep(after, await readPhoneState());
        if (step) navigation.navigate(step as never);
        else await finish();
      } finally {
        setBusy(false);
      }
    },
    [navigation, finish],
  );

  return { next, finish, busy };
}
