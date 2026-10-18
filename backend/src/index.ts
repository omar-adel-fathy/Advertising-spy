// AdSpyer Worker entrypoint — /api/* backend + static SPA (web/dist) fallback
import { Hono } from 'hono';
import { Env } from './env';
import { auth } from './routes/auth';
import { spy } from './routes/spy';
import { analysis } from './routes/analysis';
import { account } from './routes/account';
import { ads } from './routes/ads';
import { admin } from './routes/admin';
import { brandkit } from './routes/brandkit';
import { agent } from './routes/agent';
import { poolStatus, hasApifyKeys } from './apify';
import { readSession, SESSION_COOKIE } from './auth';
import { LOG_BODY, LOG_OUTPUT, SKIP_NAMES, buildOutput, clientInfo, eventName, sanitize, writeEvent } from './track';
import { track } from './routes/track';

const app = new Hono<{ Bindings: Env }>();

app.use('/api/*', async (c, next) => {
  const origin = c.req.header('Origin');
  if (origin && origin === new URL(c.req.url).origin) {
    c.header('Access-Control-Allow-Origin', origin);
    c.header('Access-Control-Allow-Credentials', 'true');
  }
  c.header('X-Robots-Tag', 'index, follow');
  await next();
});

// ---- activity tracking: every page hit + API call is recorded for the admin console ----
const decodeJwtPart = (tok: string): any => {
  try {
    const b = tok.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(b + '='.repeat((4 - (b.length % 4)) % 4)));
  } catch {
    return null;
  }
};

app.use('*', async (c, next) => {
  const path = c.req.path;
  const method = c.req.method;
  const isApi = path.startsWith('/api/');
  const isPage = !isApi && method === 'GET' && (c.req.header('Accept') ?? '').includes('text/html');
  const skip = !isApi && !isPage ? true : path === '/api/health' || path === '/api/track' || (path.startsWith('/api/admin/') && path !== '/api/admin/login') || method === 'OPTIONS';
  if (skip) return next();

  const start = Date.now();
  const rel = path.replace(/^\/api\//, '');
  let body: unknown;
  if (isApi && (method === 'POST' || method === 'PUT') && LOG_BODY.has(rel) && Number(c.req.header('Content-Length') ?? 0) < 4_000_000) {
    body = await c.req.raw.clone().json().catch(() => undefined);
  }
  await next();

  try {
    const session = isApi ? await readSession(c.req.raw, c.env) : null;
    let userId = session?.sub ?? null;
    let email = session?.email ?? null;
    // login / signup / google callback issue the session cookie in this very response
    const setCookie = c.res.headers.get('Set-Cookie') ?? '';
    if (!userId && setCookie.startsWith(`${SESSION_COOKIE}=`)) {
      const claims = decodeJwtPart(setCookie.slice(SESSION_COOKIE.length + 1).split(';')[0]);
      if (claims?.sub) {
        userId = claims.sub;
        email = claims.email ?? null;
      }
    }
    const detail: Record<string, unknown> = {};
    const q = new URL(c.req.url).search;
    if (q && isApi) detail.query = Object.fromEntries(new URL(c.req.url).searchParams.entries());
    if (body !== undefined) detail.body = body;
    if (c.res.status >= 400 && (c.res.headers.get('Content-Type') ?? '').includes('json')) {
      const j = (await c.res.clone().json().catch(() => null)) as { error?: string } | null;
      if (j?.error) detail.error = j.error;
    }
    if (c.error) detail.exception = String(c.error.message ?? c.error).slice(0, 300);
    const name = isApi ? eventName(method, path) : 'page.load';
    if (SKIP_NAMES.has(name) && c.res.status < 400) return;
    const sid = c.req.header('X-Session-Id') ?? null;
    const vid = c.req.header('X-Visitor-Id') ?? null;
    const kind = isPage ? 'hit' : c.res.status >= 500 || c.error ? 'error' : rel.startsWith('auth/') || name === 'admin.login' ? 'auth' : 'api';
    const row = {
      kind: name === 'admin.login' ? ('admin' as const) : (kind as 'hit' | 'error' | 'auth' | 'api'),
      name,
      path,
      method,
      status: c.res.status,
      ms: Date.now() - start,
      user_id: userId,
      email,
      visitor_id: vid,
      session_id: sid,
      referrer: c.req.header('Referer') ?? null,
      lang: (c.req.header('Accept-Language') ?? '').split(',')[0].slice(0, 12) || null,
      detail: Object.keys(detail).length ? sanitize(detail) : null,
    };
    const capture = LOG_OUTPUT.has(name) && c.res.status < 400 ? c.res.clone() : null;
    const client = clientInfo(c.req.raw);
    c.executionCtx.waitUntil(
      (async () => {
        let output: string | null = null;
        if (capture) {
          // reads a tee of the response (incl. the streaming agent) after the client already has it
          const text = await capture.text().catch(() => '');
          output = text ? buildOutput(name, capture.headers.get('Content-Type') ?? '', text) : null;
        }
        await writeEvent(c.env, client, { ...row, output });
      })(),
    );
  } catch {
    /* tracking must never break the request path */
  }
});

app.options('/api/*', (c) => new Response(null, { status: 204 }));

app.get('/api/health', async (c) => {
  const [pool, apifyReady] = await Promise.all([poolStatus(c.env), hasApifyKeys(c.env)]);
  return c.json({
    ok: true,
    service: 'adspyer',
    version: '1.0.0',
    configured: {
      apify: apifyReady,
      nim: Boolean((c.env.NIM_API_KEYS ?? '').trim()),
      google: Boolean(c.env.GOOGLE_CLIENT_ID && c.env.GOOGLE_CLIENT_SECRET),
      jwt: Boolean(c.env.JWT_SECRET),
      admin: Boolean(c.env.ADMIN_USER && c.env.ADMIN_PASSWORD),
    },
    apifyPool: pool
      ? {
          keys: pool.totalKeys,
          managed: pool.managed,
          budgetUsdPerKey: pool.budgetUsdPerKey,
          tripped: pool.perKey.filter((k) => k.disabled).length,
          overBudget: pool.perKey.filter((k) => k.usageUsd != null && k.usageUsd >= pool.budgetUsdPerKey).length,
        }
      : null,
  });
});

app.route('/api/auth', auth);
app.route('/api/spy', spy);
app.route('/api/analysis', analysis);
app.route('/api/account', account);
app.route('/api/ads', ads);
app.route('/api/admin', admin);
app.route('/api/brandkit', brandkit);
app.route('/api/agent', agent);
app.route('/api/track', track);

// API 404 (before assets)
app.notFound(async (c) => {
  if (c.req.path.startsWith('/api/')) return Response.json({ error: 'NOT_FOUND' }, { status: 404 });
  return c.env.ASSETS.fetch(c.req.raw);
});

export default app;
