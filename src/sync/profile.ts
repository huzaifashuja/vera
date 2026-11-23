import { getDoc, setDoc } from '@react-native-firebase/firestore';

import { config } from '../config';
import { hasSetting, loadSettings, saveSetting, type Settings } from '../db/settings';
import { withTimeout } from '../utils/devLog';
import { ensureSession, getDb, userDoc } from './client';
import { profileFromSettings, settingsFromProfile } from './profileMap';

/**
 * The user's profile in Firestore (`users/{uid}`, owner-only): goals, setup answers and the
 * settings that follow them to a new phone. Saved after setup and on changes; read back after log in.
 */

/** Saves this phone's goals, answers and portable settings to the account. Never throws. */
export async function pushProfile(): Promise<boolean> {
  const db = getDb();
  const userId = await ensureSession();
  if (!db || !userId) return false;
  try {
    const settings = await loadSettings();
    const faithAnswered = await hasSetting('faithVerse');
    await withTimeout(
      setDoc(
        userDoc(db, userId),
        // JSON round trip drops undefined values, which Firestore refuses.
        JSON.parse(JSON.stringify({ ...profileFromSettings(settings, { faithAnswered }), updated_at: new Date().toISOString() })),
        { merge: true },
      ),
      config.requestTimeoutMs,
    );
    return true;
  } catch (e) {
    console.warn(`[profile] save failed: ${String(e)}`);
    return false;
  }
}

/**
 * Reads the account's profile and writes it on this phone. Returns whether setup was finished on
 * an earlier phone (then only the phone-level steps are left) and whether the verse question was
 * answered, or null when there is no profile.
 */
export async function pullProfile(): Promise<{ onboardingDone: boolean; faithAnswered: boolean } | null> {
  const db = getDb();
  const userId = await ensureSession();
  if (!db || !userId) return null;
  try {
    const snap = await withTimeout(getDoc(userDoc(db, userId)), config.requestTimeoutMs);
    if (!snap.exists()) return null;
    const { settings, onboardingDone } = settingsFromProfile(snap.data());
    for (const key of Object.keys(settings) as (keyof Settings)[]) {
      await saveSetting(key, settings[key] as never);
    }
    return { onboardingDone, faithAnswered: settings.faithVerse !== undefined };
  } catch (e) {
    console.warn(`[profile] restore failed: ${String(e)}`);
    return null;
  }
}
