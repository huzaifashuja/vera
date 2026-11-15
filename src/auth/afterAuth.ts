import AccessibilityReader from '../../modules/accessibility-reader';
import { clearAllData } from '../db';
import { recomputeStreak } from '../db/streak';
import { BEHAVIORS, loadSettings, saveSetting } from '../db/settings';
import { getGrantedTypes } from '../health';
import { resetTo } from '../navigation/types';
import { isQuestionnaireComplete } from '../plan/baseline';
import { pullActions, pushRecentActions } from '../sync/actions';
import { pullBreaks, pushRecentBreaks } from '../sync/breaks';
import { ensureSession } from '../sync/client';
import { pullProfile, pushProfile } from '../sync/profile';
import { clearThumbnails } from '../utils/fileLogger';
import { forgetPhoneSettings, rememberPhoneSettings, restorePhoneSettings } from './phoneMemory';
import { nextStep, readPhoneState, setRestoring } from './phoneSteps';

type AppHooks = { reloadSettings: () => Promise<unknown>; runCycle?: () => Promise<unknown> };

/**
 * Where to go once someone has signed up or logged in:
 * - setup already finished on this phone (an older anonymous install that just signed up): Today
 * - log in with a finished profile (new phone, reinstall, or after logging out): the account's
 *   tasks, ticks and plans come back from Supabase, and this phone's own settings (data sources,
 *   Health Connect types, the verse choice) from its per-account memory. Then only the phone steps
 *   that still need the user are shown (src/auth/phoneSteps.ts); with none left, straight to Today
 * - otherwise, including a profile with unanswered setup questions: setup from the goals
 */
export async function routeAfterAuth(kind: 'signUp' | 'logIn', app: AppHooks): Promise<void> {
  const local = await loadSettings();
  if (local.onboardingDone) {
    void pushProfile();
    resetTo('Tabs');
    return;
  }
  if (kind === 'logIn') {
    const restored = await pullProfile();
    const userId = await ensureSession();
    // The account's verse preference (if answered) is newer than this phone's memory of it.
    const memory = userId ? await restorePhoneSettings(userId, { keepFaith: !!restored?.faithAnswered }) : null;
    // Health Connect keeps its grants through a log out: they are the truth for which types to read.
    if (!memory?.health) {
      const granted = await getGrantedTypes();
      if (Object.values(granted).some(Boolean)) await saveSetting('health', granted);
    }
    const s = await app.reloadSettings().then(() => loadSettings());
    const goals = BEHAVIORS.filter((b) => s.goals.includes(b));
    if (restored?.onboardingDone && isQuestionnaireComplete(s.baseline, goals)) {
      // Tasks done before logging out, plans, breaks and the streak come back from the account.
      await pullActions();
      await pullBreaks();
      await recomputeStreak().catch(() => {});
      await setRestoring(true);
      const step = nextStep(null, await readPhoneState());
      if (step) {
        resetTo('Setup', step);
        return;
      }
      await saveSetting('onboardingDone', true);
      await setRestoring(false);
      await app.reloadSettings();
      resetTo('Tabs');
      void app.runCycle?.();
      return;
    }
  }
  resetTo('Setup');
}

/**
 * Before logging out: saves the last days' tasks and breaks to the account (so no tick or level
 * is lost) and keeps this phone's own settings for this account. Returns false when they could
 * not be saved (offline): the caller then keeps the user signed in rather than lose progress.
 */
export async function prepareLogOut(): Promise<boolean> {
  const userId = await ensureSession();
  if (!userId) return true;
  const [actions, breaks] = await Promise.all([pushRecentActions(), pushRecentBreaks()]);
  if (!actions || !breaks) return false;
  await rememberPhoneSettings(userId);
  return true;
}

/** Deleting the account: forget this phone's memory of it too. Read the id before deleting. */
export async function forgetAccountOnPhone(userId: string | null): Promise<void> {
  await forgetPhoneSettings(userId);
}

/** The signed-in user's id, or null. */
export const currentUserId = ensureSession;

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
