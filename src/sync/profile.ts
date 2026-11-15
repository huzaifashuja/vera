import { config } from '../config';
import { hasSetting, loadSettings, saveSetting, type Settings } from '../db/settings';
import { withTimeout } from '../utils/devLog';
import { ensureSession, getSupabase } from './client';
import { profileFromSettings, settingsFromProfile } from './profileMap';

/**
 * The user's profile in Supabase (`profiles`, owner-only): goals, setup answers and the settings
 * that follow them to a new phone. Saved after setup and on changes; read back after log in.
 */

/** Saves this phone's goals, answers and portable settings to the account. Never throws. */
export async function pushProfile(): Promise<boolean> {
  const supabase = getSupabase();
  const userId = await ensureSession();
  if (!supabase || !userId) return false;
  try {
    const settings = await loadSettings();
    const faithAnswered = await hasSetting('faithVerse');
    const { error } = await withTimeout(
      supabase
        .from('profiles')
        .upsert({ user_id: userId, ...profileFromSettings(settings, { faithAnswered }), updated_at: new Date().toISOString() }, { onConflict: 'user_id' }),
      config.requestTimeoutMs,
    );
    if (error) console.warn(`[profile] save failed: ${error.message}`);
    return !error;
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
  const supabase = getSupabase();
  const userId = await ensureSession();
  if (!supabase || !userId) return null;
  try {
    const { data, error } = await withTimeout(
      supabase
        .from('profiles')
        .select('goals, language, baseline, settings, onboarding_done')
        .eq('user_id', userId)
        .maybeSingle(),
      config.requestTimeoutMs,
    );
    if (error || !data) return null;
    const { settings, onboardingDone } = settingsFromProfile(data);
    for (const key of Object.keys(settings) as (keyof Settings)[]) {
      await saveSetting(key, settings[key] as never);
    }
    return { onboardingDone, faithAnswered: settings.faithVerse !== undefined };
  } catch (e) {
    console.warn(`[profile] restore failed: ${String(e)}`);
    return null;
  }
}
