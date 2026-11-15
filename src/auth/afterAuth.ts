import AccessibilityReader from '../../modules/accessibility-reader';
import { clearAllData } from '../db';
import { loadSettings } from '../db/settings';
import { resetTo } from '../navigation/types';
import { pullProfile, pushProfile } from '../sync/profile';
import { clearThumbnails } from '../utils/fileLogger';

/**
 * Where to go once someone has signed up or logged in:
 * - setup already finished on this phone (an older anonymous install that just signed up): Today
 * - log in with a finished profile (new phone or reinstall): only the phone steps are left
 *   (verse choice, permissions, model, apps), because those belong to the phone
 * - otherwise: setup from the goals
 */
export async function routeAfterAuth(kind: 'signUp' | 'logIn', reloadSettings: () => Promise<unknown>): Promise<void> {
  const local = await loadSettings();
  if (local.onboardingDone) {
    void pushProfile();
    resetTo('Tabs');
    return;
  }
  if (kind === 'logIn') {
    const restored = await pullProfile();
    await reloadSettings();
    if (restored?.onboardingDone) {
      // The phone steps: the verse choice (kept on the phone only), then permissions, model, apps.
      resetTo('Setup', 'Faith');
      return;
    }
  }
  resetTo('Setup');
}

/**
 * Removes this phone's personal data: tasks, plans, streak, settings, captured videos, Evals rows
 * and thumbnails, and pending notifications. The downloaded models stay unless [models] is true.
 */
export async function clearPhoneData({ models }: { models: boolean }): Promise<void> {
  await AccessibilityReader.cancelStreakNotifications().catch(() => {});
  await AccessibilityReader.deleteAllCaptured();
  if (models) await AccessibilityReader.deleteModel().catch(() => {});
  clearThumbnails();
  await clearAllData();
}
