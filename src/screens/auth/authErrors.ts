import { t } from '../../i18n';
import { MIN_PASSWORD, type AuthProblem, type EmailError, type PasswordError } from '../../auth/validate';

/** The words for each form and account problem, shared by Create account, Log in and Settings. */
export function emailMessage(e: EmailError | null): string | null {
  if (!e) return null;
  return e === 'empty' ? t.auth.errors.emailEmpty : t.auth.errors.emailInvalid;
}

export function passwordMessage(e: PasswordError | null): string | null {
  if (!e) return null;
  return e === 'empty' ? t.auth.errors.passwordEmpty : t.auth.errors.passwordShort(MIN_PASSWORD);
}

export function problemMessage(p: AuthProblem): string {
  return t.auth.errors[p];
}
