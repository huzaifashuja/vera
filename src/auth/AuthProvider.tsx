import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { config } from '../config';
import { getSupabase } from '../sync/client';
import { authProblem, normalizeEmail, type AuthProblem } from './validate';

/**
 * One source of truth for whether someone is signed in, built on Supabase Auth. Email and password
 * only; no email confirmation (switch "Confirm email" off in the Supabase dashboard).
 */

export type AuthStatus = 'loading' | 'signedOut' | 'signedIn';
export type AuthResult = { ok: true } | { ok: false; problem: AuthProblem };

type AuthContextValue = {
  status: AuthStatus;
  email: string | null;
  signUp: (email: string, password: string) => Promise<AuthResult>;
  signIn: (email: string, password: string) => Promise<AuthResult>;
  signOut: () => Promise<void>;
  changePassword: (password: string) => Promise<AuthResult>;
  /** Deletes the account and everything stored in it (supabase/functions/delete-account). */
  deleteAccount: () => Promise<AuthResult>;
};

const REQUEST_TIMEOUT_MS = 15_000;

/** A session from Create account or Log in. An anonymous one (older builds) does not count. */
const isRealSession = (s: Session | null): boolean => !!s && !s.user.is_anonymous;

const fail = (problem: AuthProblem): AuthResult => ({ ok: false, problem });

function withTimeout<T>(p: PromiseLike<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), REQUEST_TIMEOUT_MS);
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
  const [session, setSession] = useState<Session | null>(null);
  const [status, setStatus] = useState<AuthStatus>(config.cloudConfigured ? 'loading' : 'signedOut');

  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) return;
    let alive = true;
    const apply = (s: Session | null) => {
      if (!alive) return;
      setSession(s);
      setStatus(isRealSession(s) ? 'signedIn' : 'signedOut');
    };
    // The stored session opens the app offline too; supabase-js refreshes it when it can.
    withTimeout(supabase.auth.getSession())
      .then(({ data }) => apply(data.session))
      .catch(() => apply(null));
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => apply(s));
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const signUp = useCallback(async (rawEmail: string, password: string): Promise<AuthResult> => {
    const supabase = getSupabase();
    if (!supabase) return fail('unknown');
    const email = normalizeEmail(rawEmail);
    try {
      // An anonymous account from an older build becomes this real account, keeping its plans.
      const { data: current } = await supabase.auth.getSession();
      if (current.session?.user.is_anonymous) {
        const { data, error } = await withTimeout(supabase.auth.updateUser({ email, password }));
        if (!error && data.user?.email?.toLowerCase() === email) {
          await supabase.auth.refreshSession().catch(() => {});
          return { ok: true };
        }
        if (error && authProblem(error) === 'already_registered') return fail('already_registered');
        // The email change was not applied at once: start a fresh account instead.
        await supabase.auth.signOut().catch(() => {});
      }
      const { data, error } = await withTimeout(supabase.auth.signUp({ email, password }));
      if (error) return fail(authProblem(error));
      if (!data.session) return fail('confirm_email');
      return { ok: true };
    } catch (e) {
      return fail(authProblem(e as Error));
    }
  }, []);

  const signIn = useCallback(async (rawEmail: string, password: string): Promise<AuthResult> => {
    const supabase = getSupabase();
    if (!supabase) return fail('unknown');
    try {
      const { error } = await withTimeout(
        supabase.auth.signInWithPassword({ email: normalizeEmail(rawEmail), password }),
      );
      return error ? fail(authProblem(error)) : { ok: true };
    } catch (e) {
      return fail(authProblem(e as Error));
    }
  }, []);

  const signOut = useCallback(async () => {
    const supabase = getSupabase();
    if (!supabase) return;
    try {
      await withTimeout(supabase.auth.signOut());
    } catch {
      // Offline: the local session is still cleared by supabase-js.
    }
  }, []);

  const changePassword = useCallback(async (password: string): Promise<AuthResult> => {
    const supabase = getSupabase();
    if (!supabase) return fail('unknown');
    try {
      const { error } = await withTimeout(supabase.auth.updateUser({ password }));
      return error ? fail(authProblem(error)) : { ok: true };
    } catch (e) {
      return fail(authProblem(e as Error));
    }
  }, []);

  const deleteAccount = useCallback(async (): Promise<AuthResult> => {
    const supabase = getSupabase();
    if (!supabase) return fail('unknown');
    try {
      const { error } = await withTimeout(supabase.functions.invoke('delete-account', { method: 'POST' }));
      if (error) {
        console.log(`[auth] delete account failed: ${String(error.message ?? error)}`);
        return fail('network');
      }
      await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
      return { ok: true };
    } catch (e) {
      return fail(authProblem(e as Error));
    }
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      email: isRealSession(session) ? (session?.user.email ?? null) : null,
      signUp,
      signIn,
      signOut,
      changePassword,
      deleteAccount,
    }),
    [status, session, signUp, signIn, signOut, changePassword, deleteAccount],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthContextValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth must be used inside AuthProvider');
  return v;
}
