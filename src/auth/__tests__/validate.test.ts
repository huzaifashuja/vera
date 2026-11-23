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
  it('maps Firebase error codes', () => {
    expect(authProblem({ code: 'auth/wrong-password' })).toBe('wrong_credentials');
    expect(authProblem({ code: 'auth/invalid-credential' })).toBe('wrong_credentials');
    expect(authProblem({ code: 'auth/user-not-found' })).toBe('wrong_credentials');
    expect(authProblem({ code: 'auth/email-already-in-use' })).toBe('already_registered');
    expect(authProblem({ code: 'auth/credential-already-in-use' })).toBe('already_registered');
    expect(authProblem({ code: 'auth/invalid-email' })).toBe('invalid_email');
    expect(authProblem({ code: 'auth/weak-password' })).toBe('weak_password');
    expect(authProblem({ code: 'auth/too-many-requests' })).toBe('rate_limited');
    expect(authProblem({ code: 'auth/network-request-failed' })).toBe('network');
    expect(authProblem({ code: 'auth/requires-recent-login' })).toBe('login_again');
    expect(authProblem({ code: 'auth/operation-not-allowed' })).toBe('signups_disabled');
  });

  it('maps message-only network failures', () => {
    expect(authProblem({ message: 'Network request failed' })).toBe('network');
    expect(authProblem(new Error('timeout'))).toBe('network');
  });

  it('falls back to unknown', () => {
    expect(authProblem(null)).toBe('unknown');
    expect(authProblem({ code: 'auth/something-new' })).toBe('unknown');
  });
});
