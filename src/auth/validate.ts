/** Checks for the sign-up and log-in forms, and plain names for Supabase Auth errors. Pure, unit tested. */

/** Must match "Minimum password length" in the Supabase dashboard and supabase/config.toml. */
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
  | 'link_expired'
  | 'email_limit'
  | 'weak_password'
  | 'same_password'
  | 'rate_limited'
  | 'network'
  | 'signups_disabled'
  | 'guests_disabled'
  | 'confirm_email'
  | 'unknown';

type ErrorLike = { code?: string; name?: string; message?: string; status?: number } | null | undefined;

/** Turns a Supabase Auth error (or a thrown error) into one of a few plain cases. */
export function authProblem(err: ErrorLike): AuthProblem {
  if (!err) return 'unknown';
  const code = err.code ?? '';
  const message = (err.message ?? '').toLowerCase();
  if (code === 'invalid_credentials' || message.includes('invalid login credentials')) return 'wrong_credentials';
  if (code === 'user_already_exists' || code === 'email_exists' || message.includes('already registered')) {
    return 'already_registered';
  }
  if (code === 'email_address_invalid') return 'invalid_email';
  if (code === 'otp_expired' || code === 'flow_state_expired' || code === 'flow_state_not_found') return 'link_expired';
  if (code === 'weak_password') return 'weak_password';
  if (code === 'same_password') return 'same_password';
  // Supabase's built-in mailer sends only a few emails an hour for the whole project.
  if (code === 'over_email_send_rate_limit') return 'email_limit';
  if (code.startsWith('over_') || err.status === 429) return 'rate_limited';
  if (code === 'signup_disabled' || code === 'email_provider_disabled') return 'signups_disabled';
  if (code === 'anonymous_provider_disabled') return 'guests_disabled';
  if (code === 'email_not_confirmed') return 'confirm_email';
  if (err.name === 'AuthRetryableFetchError' || /network|fetch|timeout|offline/.test(message)) return 'network';
  return 'unknown';
}
