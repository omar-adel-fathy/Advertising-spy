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

// API 404 (before assets)
app.notFound(async (c) => {
  if (c.req.path.startsWith('/api/')) return Response.json({ error: 'NOT_FOUND' }, { status: 404 });
  return c.env.ASSETS.fetch(c.req.raw);
});

export default app;
