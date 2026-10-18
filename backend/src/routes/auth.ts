// /api/auth/* — register (email+password+consent), login, Google OAuth, logout, me
import { Hono } from 'hono';
import { Env } from '../env';
import {
  SESSION_COOKIE,
  clearingCookie,
  hashPassword,
  jsonError,
  randomHex,
  readSession,
  sessionCookie,
  signToken,
  verifyPassword,
} from '../auth';
import { createUser, getUserByEmail, getUserById, setConsent, upsertGoogleUser } from '../db';
import { googleAuthUrl, googleConfigured, googleExchangeCode } from '../google';
import { hasApifyKeys } from '../apify';

export const auth = new Hono<{ Bindings: Env }>();

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function withSession(c: any, user: { id: string; email: string; name: string; picture: string; provider: string }) {
  const token = await signToken(
    { sub: user.id, email: user.email, name: user.name, picture: user.picture, method: user.provider === 'google' ? 'google' : 'email' },
    c.env.JWT_SECRET!,
  );
  c.header('Set-Cookie', sessionCookie(SESSION_COOKIE, token));
  return c.json({ user: { id: user.id, email: user.email, name: user.name, picture: user.picture, provider: user.provider } });
}

// --------------------------------------------------------------- register
auth.post('/register', async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as {
    email?: string;
    password?: string;
    name?: string;
    consent?: boolean;
    locale?: string;
  };
  const email = (body.email ?? '').trim().toLowerCase();
  if (!EMAIL_RE.test(email)) return jsonError('INVALID_EMAIL', 400);
  if ((body.password ?? '').length < 8) return jsonError('WEAK_PASSWORD', 400);
  if (body.consent !== true) return jsonError('CONSENT_REQUIRED', 400); // age/terms checkbox is mandatory
  if (!c.env.JWT_SECRET) return jsonError('SERVER_NOT_CONFIGURED', 500);

  const existing = await getUserByEmail(c.env.DB, email);
  if (existing) return jsonError('EMAIL_TAKEN', 409);

  const user = await createUser(c.env.DB, {
    email,
    name: (body.name ?? '').trim() || email.split('@')[0],
    provider: 'email',
    password_hash: await hashPassword(body.password!),
    consent_at: new Date().toISOString(),
    locale: body.locale === 'en' ? 'en' : 'ar',
  });
  return withSession(c, { id: user.id, email: user.email, name: user.name, picture: '', provider: 'email' });
});

// --------------------------------------------------------------- login
auth.post('/login', async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as { email?: string; password?: string; consent?: boolean };
  const email = (body.email ?? '').trim().toLowerCase();
  const user = await getUserByEmail(c.env.DB, email);
  if (!user || !user.password_hash) return jsonError('BAD_CREDENTIALS', 401);
  const ok = await verifyPassword(body.password ?? '', user.password_hash);
  if (!ok) return jsonError('BAD_CREDENTIALS', 401);
  if (!user.consent_at) {
    if (body.consent !== true) return jsonError('CONSENT_REQUIRED', 400);
    await setConsent(c.env.DB, user.id);
  }
  if (!c.env.JWT_SECRET) return jsonError('SERVER_NOT_CONFIGURED', 500);
  return withSession(c, { id: user.id, email: user.email, name: user.name, picture: user.picture, provider: user.provider });
});

// --------------------------------------------------------------- Google OAuth
auth.get('/google', (c) => {
  if (!googleConfigured(c.env)) return jsonError('GOOGLE_NOT_CONFIGURED', 501);
  return c.redirect(googleAuthUrl(c.req.raw, c.env, randomHex(12)));
});

auth.get('/google/callback', async (c) => {
  const origin = new URL(c.req.url).origin;
  const code = c.req.query('code');
  if (c.req.query('error') || !code || !googleConfigured(c.env) || !c.env.JWT_SECRET) {
    return c.redirect(`${origin}/login?error=google`);
  }
  const info = await googleExchangeCode(c.req.raw, c.env, code);
  if (!info) return c.redirect(`${origin}/login?error=google`);
  const user = await upsertGoogleUser(c.env.DB, { email: info.email, name: info.name, picture: info.picture });
  const token = await signToken(
    { sub: user.id, email: user.email, name: user.name, picture: user.picture, method: 'google' },
    c.env.JWT_SECRET,
  );
  c.header('Set-Cookie', sessionCookie(SESSION_COOKIE, token));
  return c.redirect(`${origin}/onboarding`);
});

// --------------------------------------------------------------- demo (local only)
auth.post('/demo', async (c) => {
  if (c.env.DEMO_MODE !== 'on') return jsonError('DISABLED', 404);
  if (!c.env.JWT_SECRET) return jsonError('SERVER_NOT_CONFIGURED', 500);
  const email = `demo_${randomHex(4)}@adspyer.dev`;
  const user = await createUser(c.env.DB, {
    email,
    name: 'Demo Player',
    provider: 'email',
    password_hash: await hashPassword(randomHex(16)),
    consent_at: new Date().toISOString(),
  });
  return withSession(c, { id: user.id, email: user.email, name: user.name, picture: '', provider: 'email' });
});

// --------------------------------------------------------------- session reads
auth.get('/me', async (c) => {
  const s = await readSession(c.req.raw, c.env);
  if (!s) return jsonError('UNAUTHORIZED', 401);
  const user = await getUserById(c.env.DB, s.sub);
  if (!user) return jsonError('UNAUTHORIZED', 401);
  const [apify] = await Promise.all([hasApifyKeys(c.env)]);
  return c.json({
    user: { id: user.id, email: user.email, name: user.name, picture: user.picture, provider: user.provider, consentAt: user.consent_at },
    configured: {
      google: googleConfigured(c.env),
      apify,
      nim: Boolean((c.env.NIM_API_KEYS ?? '').trim()),
    },
  });
});

auth.post('/logout', (c) => {
  c.header('Set-Cookie', clearingCookie(SESSION_COOKIE));
  return c.json({ ok: true });
});
