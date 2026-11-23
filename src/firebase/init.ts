import { getApp } from '@react-native-firebase/app';
import { initializeAppCheck, ReactNativeFirebaseAppCheckProvider, type AppCheck } from '@react-native-firebase/app-check';

import { config } from '../config';

/**
 * Firebase setup shared by the app: App Check first (Firebase AI Logic refuses calls without it),
 * then Remote Config (src/firebase/remoteConfig.ts, loaded from App.tsx). The Firebase app itself starts natively from
 * google-services.json, so there is nothing to do here when the build has none.
 *
 * App Check provider:
 *  - Play Integrity for builds installed from Google Play.
 *  - The debug provider for development and for the judges' test build, which is installed from
 *    an APK and so cannot pass Play Integrity. Its token (APP_CHECK_DEBUG_TOKEN in .env) must be
 *    registered in the Firebase console under App Check, Manage debug tokens. Never commit it.
 */
let appCheck: AppCheck | null = null;

export function getAppCheckInstance(): AppCheck | null {
  if (!config.firebaseConfigured) return null;
  if (appCheck) return appCheck;
  try {
    const provider = new ReactNativeFirebaseAppCheckProvider();
    const debug = __DEV__ || config.appCheckDebug;
    provider.configure({
      android: debug
        ? { provider: 'debug', ...(config.appCheckDebugToken ? { debugToken: config.appCheckDebugToken } : {}) }
        : { provider: 'playIntegrity' },
    });
    appCheck = initializeAppCheck(getApp(), { provider, isTokenAutoRefreshEnabled: true });
  } catch (e) {
    console.warn(`[firebase] App Check setup failed: ${String(e)}`);
  }
  return appCheck;
}

/** Called once at start, before any Firebase AI Logic call. */
export function initFirebase(): void {
  getAppCheckInstance();
}
