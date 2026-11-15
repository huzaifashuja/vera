import AccessibilityReader from '../../modules/accessibility-reader';
import { getSupabase } from '../sync/client';

/**
 * The native model downloader asks the model-url edge function for each download link, as the
 * signed-in user (guests too). It cannot refresh a session itself, so the current access token is
 * pushed to it here: once now, before each download, and on every sign-in, refresh and sign-out.
 * Nothing secret is shipped in the app: the token is the user's own and expires within the hour.
 */

async function push(token: string): Promise<void> {
  try {
    await AccessibilityReader.setConfig({ cloudAccessToken: token });
  } catch {
    // Native module missing (tests, web): downloads are not available there anyway.
  }
}

/** Pushes the current token. getSession refreshes an expired one first when online. */
export async function pushModelAuth(): Promise<void> {
  const supabase = getSupabase();
  if (!supabase) return;
  try {
    const { data } = await supabase.auth.getSession();
    await push(data.session?.access_token ?? '');
  } catch {
    // Offline with an expired session: the downloader shows "Open Sukoon to continue".
  }
}

/** Keeps the downloader's token current. Returns the unsubscribe function. */
export function startModelAuthBridge(): () => void {
  const supabase = getSupabase();
  if (!supabase) return () => {};
  void pushModelAuth();
  const { data } = supabase.auth.onAuthStateChange((_event, session) => {
    void push(session?.access_token ?? '');
  });
  return () => data.subscription.unsubscribe();
}
