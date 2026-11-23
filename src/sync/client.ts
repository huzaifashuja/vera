import { getAuth, onAuthStateChanged, signOut, type Auth } from '@react-native-firebase/auth';
import { collection, doc, getFirestore, type CollectionReference, type DocumentReference, type Firestore } from '@react-native-firebase/firestore';

import { config } from '../config';

/**
 * Firebase access for the app. Accounts are Firebase Auth (email and password, or an anonymous
 * guest); data is Cloud Firestore under `users/{uid}` (see firestore.rules). Firebase keeps the
 * login session on the phone itself, so nothing here stores tokens.
 */

/** Null when this build has no google-services.json: the app then runs fully offline, without accounts. */
export function getFirebaseAuth(): Auth | null {
  if (!config.cloudConfigured) return null;
  try {
    return getAuth();
  } catch {
    return null;
  }
}

export function getDb(): Firestore | null {
  if (!config.cloudConfigured) return null;
  try {
    return getFirestore();
  } catch {
    return null;
  }
}

/** `users/{uid}` and its subcollections: the only place the app stores account data. */
export function userDoc(db: Firestore, uid: string): DocumentReference {
  return doc(db, 'users', uid);
}
export function userCollection(db: Firestore, uid: string, name: string): CollectionReference {
  return collection(db, 'users', uid, name);
}

let firstState: Promise<void> | null = null;

/** Resolves once Firebase has told us whether a saved session exists (or after 5 s). */
function authSettled(auth: Auth): Promise<void> {
  if (!firstState) {
    firstState = new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, 5000);
      const stop = onAuthStateChanged(auth, () => {
        clearTimeout(timer);
        stop();
        resolve();
      });
    });
  }
  return firstState;
}

/**
 * The signed-in user's id (an account or a guest), or null when nobody is signed in. Never creates
 * a session: those come only from Create account, Log in and Continue as guest (src/auth).
 */
export async function ensureSession(): Promise<string | null> {
  const auth = getFirebaseAuth();
  if (!auth) return null;
  try {
    if (!auth.currentUser) await authSettled(auth);
    return auth.currentUser?.uid ?? null;
  } catch {
    return null;
  }
}

export async function signOutCloud(): Promise<void> {
  const auth = getFirebaseAuth();
  if (!auth) return;
  try {
    await signOut(auth);
  } catch {
    // Signing out is best effort; the local session is cleared either way.
  }
}
