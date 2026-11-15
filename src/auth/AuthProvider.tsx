import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { config } from '../config';
import { getSupabase } from '../sync/client';
import { AUTH_REDIRECT, parseAuthCallback } from './callback';
import { authProblem, normalizeEmail, type AuthProblem } from './validate';

/**
 * One source of truth for whether someone is signed in, built on Supabase Auth: email and password,
 * or a guest (an anonymous Supabase user). "Confirm email" is on: Supabase emails a link that opens
 * the app at sukoon://auth/callback, and completeFromLink finishes the sign-up there. A guest who
 * adds an email keeps the same user id, so plans stay.
 */

export type AuthStatus = 'loading' | 'signedOut' | 'signedIn';
export type AuthResult = { ok: true } | { ok: false; problem: AuthProblem };

type AuthContextValue = {
  status: AuthStatus;
  email: string | null;
  /** Signed in without an account (anonymous). Plans and sync work; nothing comes back after sign out. */
  isGuest: boolean;
  /** Start as a guest: an anonymous Supabase session. */
  continueAsGuest: () => Promise<AuthResult>;
  signUp: (email: string, password: string) => Promise<AuthResult>;
  signIn: (email: string, password: string) => Promise<AuthResult>;
  signOut: () => Promise<void>;
  changePassword: (password: string) => Promise<AuthResult>;
  /** Finishes sign-up (or a guest's upgrade) from the confirmation link. */
  completeFromLink: (url: string) => Promise<AuthResult>;
  /** Sends the confirmation email again. */
  resendConfirmation: (email: string) => Promise<AuthResult>;
  /** Deletes the account and everything stored in it (supabase/functions/delete-account). */
  deleteAccount: () => Promise<AuthResult>;
};

const REQUEST_TIMEOUT_MS = 15_000;

/** A session from Create account or Log in, as opposed to a guest's. */
const isRealSession = (s: Session | null): boolean => !!s && !s.user.is_anonymous;
const isGuestSession = (s: Session | null): boolean => !!s && !!s.user.is_anonymous;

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
      // A guest is signed in too; Settings offers to turn the guest into an account.
      setStatus(s ? 'signedIn' : 'signedOut');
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

  const continueAsGuest = useCallback(async (): Promise<AuthResult> => {
    const supabase = getSupabase();
    if (!supabase) return fail('unknown');
    try {
      const { error } = await withTimeout(supabase.auth.signInAnonymously());
      return error ? fail(authProblem(error)) : { ok: true };
    } catch (e) {
      return fail(authProblem(e as Error));
    }
  }, []);

  const signUp = useCallback(async (rawEmail: string, password: string): Promise<AuthResult> => {
    const supabase = getSupabase();
    if (!supabase) return fail('unknown');
    const email = normalizeEmail(rawEmail);
    try {
      // A guest (or an anonymous account from an older build) becomes this real account, keeping its plans.
      const { data: current } = await supabase.auth.getSession();
      if (current.session?.user.is_anonymous) {
        const { data, error } = await withTimeout(
          supabase.auth.updateUser({ email, password }, { emailRedirectTo: AUTH_REDIRECT }),
        );
        // Never sign a guest out here: a typo or a dropped connection would lose their profile for
        // good. They stay a guest and see what went wrong.
        if (error) return fail(authProblem(error));
        if (data.user?.email?.toLowerCase() === email) {
          await supabase.auth.refreshSession().catch(() => {});
          return { ok: true };
        }
        // Supabase is waiting for the email to be confirmed ("Confirm email" is on). The guest stays
        // signed in and becomes the account once the link is opened.
        return fail('confirm_email');
      }
      const { data, error } = await withTimeout(
        supabase.auth.signUp({ email, password, options: { emailRedirectTo: AUTH_REDIRECT } }),
      );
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

  const completeFromLink = useCallback(async (url: string): Promise<AuthResult> => {
    const supabase = getSupabase();
    const link = parseAuthCallback(url);
    if (!supabase || !link) return fail('unknown');
    if (link.kind === 'error') return fail('link_expired');
    try {
      const { error } =
        link.kind === 'code'
          ? await withTimeout(supabase.auth.exchangeCodeForSession(link.code))
          : await withTimeout(supabase.auth.setSession({ access_token: link.accessToken, refresh_token: link.refreshToken }));
      if (!error) await supabase.auth.refreshSession().catch(() => {});
      return error ? fail(authProblem(error)) : { ok: true };
    } catch (e) {
      return fail(authProblem(e as Error));
    }
  }, []);

  const resendConfirmation = useCallback(async (rawEmail: string): Promise<AuthResult> => {
    const supabase = getSupabase();
    if (!supabase) return fail('unknown');
    const email = normalizeEmail(rawEmail);
    try {
      const { data: current } = await supabase.auth.getSession();
      // A guest's pending email is an email change; a new account's is a sign-up.
      const type = current.session?.user.is_anonymous ? 'email_change' : 'signup';
      const { error } = await withTimeout(supabase.auth.resend({ type, email, options: { emailRedirectTo: AUTH_REDIRECT } }));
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
      isGuest: isGuestSession(session),
      continueAsGuest,
      signUp,
      signIn,
      signOut,
      changePassword,
      completeFromLink,
      resendConfirmation,
      deleteAccount,
    }),
    [status, session, continueAsGuest, signUp, signIn, signOut, changePassword, completeFromLink, resendConfirmation, deleteAccount],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthContextValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth must be used inside AuthProvider');
  return v;
}
