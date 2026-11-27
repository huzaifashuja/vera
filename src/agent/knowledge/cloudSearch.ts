import { getApp } from '@react-native-firebase/app';
import { getToken } from '@react-native-firebase/app-check';
import { getAuth } from '@react-native-firebase/auth';

import { config } from '../../config';
import { getAppCheckInstance } from '../../firebase/init';
import { parseHits, type KbSearch } from './cloud';

/** Where the functions run (functions/index.js, setGlobalOptions). */
const REGION = 'europe-west1';
/** Lumi waits at most this long for the knowledge base, then uses the on-phone library. */
const TIMEOUT_MS = 7000;

/**
 * Calls the kbSearch callable function over HTTPS (the callable protocol: { data } in,
 * { result } out) with the user's ID token and an App Check token. Returns null on any failure.
 */
export const firebaseKbSearch: KbSearch = async (query, kinds, k) => {
  if (!config.firebaseConfigured || !config.kbCloud) return null;
  const user = getAuth().currentUser;
  if (!user) return null;
  const projectId = getApp().options.projectId;
  if (!projectId) return null;
  const appCheck = getAppCheckInstance();
  const [idToken, appCheckToken] = await Promise.all([
    user.getIdToken(),
    appCheck ? getToken(appCheck, false).then((r) => r.token).catch(() => null) : Promise.resolve(null),
  ]);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`https://${REGION}-${projectId}.cloudfunctions.net/kbSearch`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
        ...(appCheckToken ? { 'X-Firebase-AppCheck': appCheckToken } : {}),
      },
      body: JSON.stringify({ data: { query, kinds, k } }),
      signal: ctrl.signal,
    });
    if (!res.ok) {
      console.warn(`[lumi] knowledge base HTTP ${res.status}`);
      return null;
    }
    const json = (await res.json()) as { result?: { hits?: unknown } };
    return parseHits(json.result?.hits);
  } catch (e) {
    console.warn(`[lumi] knowledge base not reached: ${String(e)}`);
    return null;
  } finally {
    clearTimeout(timer);
  }
};
