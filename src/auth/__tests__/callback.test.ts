import { AUTH_REDIRECT, isAuthCallback, parseAuthCallback } from '../callback';

describe('auth callback links', () => {
  test('a PKCE link gives the code', () => {
    expect(parseAuthCallback(`${AUTH_REDIRECT}?code=abc123`)).toEqual({ kind: 'code', code: 'abc123' });
  });

  test('an implicit-flow link gives both tokens', () => {
    expect(parseAuthCallback(`${AUTH_REDIRECT}#access_token=a.b.c&refresh_token=r1&type=signup`)).toEqual({
      kind: 'tokens',
      accessToken: 'a.b.c',
      refreshToken: 'r1',
    });
  });

  test('an expired link reports why', () => {
    const url = `${AUTH_REDIRECT}#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired`;
    expect(parseAuthCallback(url)).toEqual({ kind: 'error', message: 'Email link is invalid or has expired' });
  });

  test('other app links are not auth links', () => {
    expect(isAuthCallback('sukoon://breaks?trigger=box')).toBe(false);
    expect(parseAuthCallback('sukoon://breaks')).toBeNull();
    expect(parseAuthCallback(null)).toBeNull();
  });
});
