import {
  createUserWithEmailAndPassword,
  deleteUser,
  EmailAuthProvider,
  linkWithCredential,
  onAuthStateChanged,
  signInAnonymously,
  signInWithEmailAndPassword,
  signOut as fbSignOut,
  updatePassword,
  type User,
} from '@react-native-firebase/auth';
import { deleteDoc, getDocs, writeBatch } from '@react-native-firebase/firestore';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { config } from '../config';
import { getDb, getFirebaseAuth, userCollection, userDoc } from '../sync/client';
import { authProblem, normalizeEmail, type AuthProblem } from './validate';

/**
 * One source of truth for whether someone is signed in, built on Firebase Auth: email and
 * password, or a guest (an anonymous user). Firebase keeps the session on the phone itself. A
 * guest who adds an email is linked to it (linkWithCredential), so the user id and the plans stay.
 */

export type AuthStatus = 'loading' | 'signedOut' | 'signedIn';
export type AuthResult = { ok: true } | { ok: false; problem: AuthProblem };

type AuthContextValue = {
  status: AuthStatus;
  email: string | null;
  /** Signed in without an account (anonymous). Plans and sync work; nothing comes back after sign out. */
  isGuest: boolean;
  /** Start as a guest: an anonymous Firebase user. */
  continueAsGuest: () => Promise<AuthResult>;
  signUp: (email: string, password: string) => Promise<AuthResult>;
  signIn: (email: string, password: string) => Promise<AuthResult>;
  signOut: () => Promise<void>;
  changePassword: (password: string) => Promise<AuthResult>;
  /** Deletes the account's data in Firestore, then the account. 'login_again' when Firebase wants a fresh log in. */
  deleteAccount: () => Promise<AuthResult>;
};

const REQUEST_TIMEOUT_MS = 15_000;

/** Every subcollection under users/{uid} (firestore.rules). */
const USER_SUBCOLLECTIONS = ['daily_aggregates', 'plans', 'user_actions', 'break_sessions'] as const;

const fail = (problem: AuthProblem): AuthResult => ({ ok: false, problem });

function withTimeout<T>(p: PromiseLike<T>, ms = REQUEST_TIMEOUT_MS): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms);
    Promise.resolve(p).then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      },
    );
  });
}

const Ctx = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [status, setStatus] = useState<AuthStatus>(config.cloudConfigured ? 'loading' : 'signedOut');

  useEffect(() => {
    const auth = getFirebaseAuth();
    if (!auth) {
      setStatus('signedOut');
      return;
    }
    // The saved session opens the app offline too; Firebase refreshes it when it can.
    return onAuthStateChanged(auth, (u) => {
      setUser(u);
      // A guest is signed in too; Settings offers to turn the guest into an account.
      setStatus(u ? 'signedIn' : 'signedOut');
    });
  }, []);

  const continueAsGuest = useCallback(async (): Promise<AuthResult> => {
    const auth = getFirebaseAuth();
    if (!auth) return fail('unknown');
    try {
      await withTimeout(signInAnonymously(auth));
      return { ok: true };
    } catch (e) {
      const problem = authProblem(e as Error);
      return fail(problem === 'signups_disabled' ? 'guests_disabled' : problem);
    }
  }, []);

  const signUp = useCallback(async (rawEmail: string, password: string): Promise<AuthResult> => {
    const auth = getFirebaseAuth();
    if (!auth) return fail('unknown');
    const email = normalizeEmail(rawEmail);
    try {
      const current = auth.currentUser;
      if (current?.isAnonymous) {
        // A guest becomes this real account, keeping its user id and plans. On any failure they
        // stay a guest and see what went wrong, so a typo never loses their profile.
        await withTimeout(linkWithCredential(current, EmailAuthProvider.credential(email, password)));
        await current.reload().catch(() => {});
        setUser(auth.currentUser);
        return { ok: true };
      }
      await withTimeout(createUserWithEmailAndPassword(auth, email, password));
      return { ok: true };
    } catch (e) {
      return fail(authProblem(e as Error));
    }
  }, []);

  const signIn = useCallback(async (rawEmail: string, password: string): Promise<AuthResult> => {
    const auth = getFirebaseAuth();
    if (!auth) return fail('unknown');
    try {
      await withTimeout(signInWithEmailAndPassword(auth, normalizeEmail(rawEmail), password));
      return { ok: true };
    } catch (e) {
      return fail(authProblem(e as Error));
    }
  }, []);

  const signOut = useCallback(async () => {
    const auth = getFirebaseAuth();
    if (!auth) return;
    try {
      await withTimeout(fbSignOut(auth));
    } catch {
      // Offline: the local session is still cleared by Firebase.
    }
  }, []);

  const changePassword = useCallback(async (password: string): Promise<AuthResult> => {
    const auth = getFirebaseAuth();
    if (!auth?.currentUser) return fail('unknown');
    try {
      await withTimeout(updatePassword(auth.currentUser, password));
      return { ok: true };
    } catch (e) {
      return fail(authProblem(e as Error));
    }
  }, []);

  const deleteAccount = useCallback(async (): Promise<AuthResult> => {
    const auth = getFirebaseAuth();
    const db = getDb();
    const current = auth?.currentUser;
    if (!auth || !db || !current) return fail('unknown');
    try {
      // No server function: the account's own data goes first (the rules allow only the owner),
      // then the account. A stale login makes the last step fail with 'login_again'.
      for (const name of USER_SUBCOLLECTIONS) {
        const snap = await withTimeout(getDocs(userCollection(db, current.uid, name)), 30_000);
        for (let i = 0; i < snap.docs.length; i += 400) {
          const batch = writeBatch(db);
          for (const d of snap.docs.slice(i, i + 400)) batch.delete(d.ref);
          await withTimeout(batch.commit(), 30_000);
        }
      }
      await withTimeout(deleteDoc(userDoc(db, current.uid)));
      await withTimeout(deleteUser(current));
      return { ok: true };
    } catch (e) {
      console.log(`[auth] delete account failed: ${String(e)}`);
      const problem = authProblem(e as Error);
      return fail(problem === 'unknown' ? 'network' : problem);
    }
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      email: user && !user.isAnonymous ? (user.email ?? null) : null,
      isGuest: !!user && user.isAnonymous,
      continueAsGuest,
      signUp,
      signIn,
      signOut,
      changePassword,
      deleteAccount,
    }),
    [status, user, continueAsGuest, signUp, signIn, signOut, changePassword, deleteAccount],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthContextValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth must be used inside AuthProvider');
  return v;
}
