import 'react-native-url-polyfill/auto';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import { secureSessionStorage } from '../auth/secureStorage';
import { config } from '../config';

let client: SupabaseClient | null = null;

/** Null when no keys are configured: the app then runs fully offline, without accounts. */
export function getSupabase(): SupabaseClient | null {
  if (!config.cloudConfigured) return null;
  if (!client) {
    client = createClient(config.supabaseUrl, config.supabaseAnonKey, {
      auth: {
        storage: secureSessionStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
      },
    });
  }
  return client;
}

/**
 * The signed-in user's id, or null when nobody is signed in. Never creates an account: accounts
 * come only from Create account and Log in (src/auth/AuthProvider.tsx). An anonymous session left
 * by an older build counts as signed out.
 */
export async function ensureSession(): Promise<string | null> {
  const supabase = getSupabase();
  if (!supabase) return null;
  try {
    const { data } = await supabase.auth.getSession();
    const user = data.session?.user;
    return user && !user.is_anonymous ? user.id : null;
  } catch {
    return null;
  }
}

export async function signOutCloud(): Promise<void> {
  const supabase = getSupabase();
  if (!supabase) return;
  try {
    await supabase.auth.signOut();
  } catch {
    // Signing out is best effort; the local session is cleared either way.
  }
}
