// Google OAuth 2.0 — authorization code flow.
// Minimal scopes: understands email + name only (no publishing, no private data).
import { Env } from './env';

export interface GoogleUserInfo {
  sub: string;
  email: string;
  email_verified?: boolean;
  name?: string;
  picture?: string;
}

export function siteUrl(req: Request, env: Env): string {
  if (env.SITE_URL && env.SITE_URL !== 'auto') return env.SITE_URL.replace(/\/$/, '');
  const url = new URL(req.url);
  const host = req.headers.get('x-forwarded-host') ?? url.host;
  const proto = req.headers.get('x-forwarded-proto') ?? url.protocol.replace(':', '') ?? 'https';
  return `${proto}://${host}`;
}

export function googleConfigured(env: Env): boolean {
  return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
}

export function googleAuthUrl(req: Request, env: Env, state: string): string {
  const redirect = `${siteUrl(req, env)}/api/auth/google/callback`;
  const p = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID!,
    redirect_uri: redirect,
    response_type: 'code',
    scope: 'openid email profile',
    state,
    access_type: 'online',
    prompt: 'select_account',
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${p.toString()}`;
}

export async function googleExchangeCode(req: Request, env: Env, code: string): Promise<GoogleUserInfo | null> {
  if (!googleConfigured(env)) return null;
  const redirect = `${siteUrl(req, env)}/api/auth/google/callback`;
  try {
    const res = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: env.GOOGLE_CLIENT_ID!,
        client_secret: env.GOOGLE_CLIENT_SECRET!,
        redirect_uri: redirect,
        grant_type: 'authorization_code',
      }),
    });
    if (!res.ok) return null;
    const tok = (await res.json()) as { access_token?: string };
    if (!tok.access_token) return null;
    const uRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { Authorization: `Bearer ${tok.access_token}` },
    });
    if (!uRes.ok) return null;
    const info = (await uRes.json()) as GoogleUserInfo;
    if (!info.email || info.email_verified === false) return null;
    return info;
  } catch {
    return null;
  }
}

