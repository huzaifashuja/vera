import { authProblem, emailError, MIN_PASSWORD, normalizeEmail, passwordError } from '../validate';

describe('emailError', () => {
  it('accepts ordinary addresses', () => {
    expect(emailError('raffay@example.com')).toBeNull();
    expect(emailError('  a.b+c@mail.co.uk  ')).toBeNull();
  });

  it('flags empty and malformed addresses', () => {
    expect(emailError('   ')).toBe('empty');
    expect(emailError('raffay')).toBe('invalid');
    expect(emailError('raffay@example')).toBe('invalid');
    expect(emailError('raf fay@example.com')).toBe('invalid');
  });

  it('normalizes case and spaces', () => {
    expect(normalizeEmail('  Raffay@Example.COM ')).toBe('raffay@example.com');
  });
});

describe('passwordError', () => {
  it('needs a minimum length on sign up only', () => {
    expect(passwordError('short', true)).toBe('short');
    expect(passwordError('short', false)).toBeNull();
    expect(passwordError('x'.repeat(MIN_PASSWORD), true)).toBeNull();
  });

  it('flags an empty password either way', () => {
    expect(passwordError('', true)).toBe('empty');
    expect(passwordError('', false)).toBe('empty');
  });
});

describe('authProblem', () => {
  it('maps Supabase error codes', () => {
    expect(authProblem({ code: 'invalid_credentials' })).toBe('wrong_credentials');
    expect(authProblem({ code: 'user_already_exists' })).toBe('already_registered');
    expect(authProblem({ code: 'email_exists' })).toBe('already_registered');
    expect(authProblem({ code: 'weak_password' })).toBe('weak_password');
    expect(authProblem({ code: 'same_password' })).toBe('same_password');
    expect(authProblem({ code: 'over_request_rate_limit' })).toBe('rate_limited');
    expect(authProblem({ code: 'signup_disabled' })).toBe('signups_disabled');
    expect(authProblem({ code: 'email_not_confirmed' })).toBe('confirm_email');
  });

  it('maps older message-only errors and network failures', () => {
    expect(authProblem({ message: 'Invalid login credentials' })).toBe('wrong_credentials');
    expect(authProblem({ message: 'User already registered' })).toBe('already_registered');
    expect(authProblem({ name: 'AuthRetryableFetchError', message: 'x' })).toBe('network');
    expect(authProblem({ message: 'Network request failed' })).toBe('network');
    expect(authProblem({ status: 429 })).toBe('rate_limited');
  });

  it('falls back to unknown', () => {
    expect(authProblem(null)).toBe('unknown');
    expect(authProblem({ code: 'something_new' })).toBe('unknown');
  });
});

describe('guest mode errors', () => {
  test('guest sign-in switched off in Supabase reads as its own case', () => {
    expect(authProblem({ code: 'anonymous_provider_disabled', message: 'Anonymous sign-ins are disabled' })).toBe('guests_disabled');
  });
  test('the hourly email cap is told apart from a short rate limit', () => {
    expect(authProblem({ code: 'over_email_send_rate_limit', status: 429 })).toBe('email_limit');
    expect(authProblem({ code: 'over_request_rate_limit', status: 429 })).toBe('rate_limited');
  });
  test('an address Supabase refuses is reported as such, not as something went wrong', () => {
    expect(authProblem({ code: 'email_address_invalid', status: 400 })).toBe('invalid_email');
  });
});
