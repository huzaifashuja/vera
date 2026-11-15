/**
 * The link in Supabase's confirmation emails (sign-up, and a guest adding an email) opens the app
 * at sukoon://auth/callback. With the PKCE flow it carries ?code=...; an older implicit-flow link
 * carries #access_token=...&refresh_token=...; a failed or expired link carries error_description.
 * Pure parsing, so it is unit-tested.
 */
export const AUTH_REDIRECT = 'sukoon://auth/callback';

export type AuthCallback =
  | { kind: 'code'; code: string }
  | { kind: 'tokens'; accessToken: string; refreshToken: string }
  | { kind: 'error'; message: string }
  | null;

function params(part: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const pair of part.split('&')) {
    if (!pair) continue;
    const i = pair.indexOf('=');
    const key = decodeURIComponent(i < 0 ? pair : pair.slice(0, i));
    const value = i < 0 ? '' : decodeURIComponent(pair.slice(i + 1).replace(/\+/g, ' '));
    out[key] = value;
  }
  return out;
}

export function isAuthCallback(url: string | null | undefined): boolean {
  return !!url && url.startsWith(AUTH_REDIRECT);
}

export function parseAuthCallback(url: string | null | undefined): AuthCallback {
  if (!isAuthCallback(url)) return null;
  const rest = url!.slice(AUTH_REDIRECT.length);
  const hashAt = rest.indexOf('#');
  const query = params((hashAt < 0 ? rest : rest.slice(0, hashAt)).replace(/^\?/, ''));
  const hash = hashAt < 0 ? {} : params(rest.slice(hashAt + 1));
  const all = { ...query, ...hash };
  if (all.error_description || all.error) return { kind: 'error', message: all.error_description || all.error };
  if (all.code) return { kind: 'code', code: all.code };
  if (all.access_token && all.refresh_token) {
    return { kind: 'tokens', accessToken: all.access_token, refreshToken: all.refresh_token };
  }
  return null;
}
