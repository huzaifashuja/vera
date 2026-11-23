/** Checks for the sign-up and log-in forms, and plain names for Firebase Auth errors. Pure, unit tested. */

/** Must match the password length the Firebase console enforces (Firebase itself needs 6). */
export const MIN_PASSWORD = 8;

export type EmailError = 'empty' | 'invalid';
export type PasswordError = 'empty' | 'short';

/** A practical check, not RFC 5322: something@something.tld with no spaces. */
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function emailError(email: string): EmailError | null {
  const e = email.trim();
  if (e.length === 0) return 'empty';
  return EMAIL_RE.test(e) ? null : 'invalid';
}

/** On log in only emptiness matters: older accounts may have shorter passwords. */
export function passwordError(password: string, forSignUp: boolean): PasswordError | null {
  if (password.length === 0) return 'empty';
  if (forSignUp && password.length < MIN_PASSWORD) return 'short';
  return null;
}

export type AuthProblem =
  | 'wrong_credentials'
  | 'already_registered'
  | 'invalid_email'
  | 'weak_password'
  | 'rate_limited'
  | 'network'
  | 'signups_disabled'
  | 'guests_disabled'
  | 'login_again'
  | 'unknown';

type ErrorLike = { code?: string; name?: string; message?: string } | null | undefined;

/** Turns a Firebase Auth error (or a thrown error) into one of a few plain cases. */
export function authProblem(err: ErrorLike): AuthProblem {
  if (!err) return 'unknown';
  const code = (err.code ?? '').replace(/^auth\//, '');
  const message = (err.message ?? '').toLowerCase();
  if (['wrong-password', 'invalid-credential', 'user-not-found', 'invalid-login-credentials'].includes(code)) return 'wrong_credentials';
  if (code === 'email-already-in-use' || code === 'credential-already-in-use') return 'already_registered';
  if (code === 'invalid-email') return 'invalid_email';
  if (code === 'weak-password') return 'weak_password';
  if (code === 'too-many-requests') return 'rate_limited';
  if (code === 'network-request-failed') return 'network';
  if (code === 'requires-recent-login') return 'login_again';
  if (code === 'operation-not-allowed' || code === 'admin-restricted-operation') return 'signups_disabled';
  if (/network|fetch|timeout|offline/.test(message)) return 'network';
  return 'unknown';
}
