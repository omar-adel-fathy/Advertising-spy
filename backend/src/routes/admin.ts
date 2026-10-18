// /api/admin/* — admin panel API with secret credentials (separate JWT cookie).
// Admin can: view stats, review pending listings, approve/reject/feature them.
import { Hono } from 'hono';
import { Env } from '../env';
import { ADMIN_COOKIE, clearingCookie, jsonError, sessionCookie, verifyAdminToken, signAdminToken } from '../auth';
import { logEvent, recentAudit } from '../audit';
import { poolStatus, getKeys, saveKeys, resetPoolState, plausibleKey, maskKey, MAX_POOL_KEYS } from '../apify';
import { nimStatus } from '../nvidia';
import { ListingRow } from './ads';
import { registerAnalytics } from './adminAnalytics';

export const admin = new Hono<{ Bindings: Env }>();

function requireAdmin(c: any): Promise<boolean> {
  const cookie = c.req.header('Cookie') ?? '';
  const token = cookie.split(';').find((s: string) => s.trim().startsWith(`${ADMIN_COOKIE}=`));
  if (!token) return Promise.resolve(false);
  return verifyAdminToken(token.split('=').slice(1).join('='), c.env);
}

admin.post('/login', async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as { user?: string; password?: string };
  // accept the configured admin user or its alias (e.g. name or email), trimmed
  const sentUser = (body.user ?? '').trim();
  const aliases = [c.env.ADMIN_USER, c.env.ADMIN_USER_ALT].filter(Boolean) as string[];
  const okUser = aliases.length > 0 && aliases.includes(sentUser);
  const okPass =
    Boolean(c.env.ADMIN_PASSWORD && c.env.ADMIN_PASSWORD.length >= 8) &&
    (await deterministicHash((body.password ?? '').trim())) === (await deterministicHash(c.env.ADMIN_PASSWORD!));
  if (!okUser || !okPass || !c.env.JWT_SECRET) return jsonError('BAD_ADMIN_CREDENTIALS', 401);
  const token = await signAdminToken(c.env);
  c.header('Set-Cookie', sessionCookie(ADMIN_COOKIE, token, 1));
  return c.json({ ok: true });
});

/** Deterministic hash for comparing the admin password against the env secret. */
async function deterministicHash(pw: string): Promise<string> {
  const enc = new TextEncoder();
  const digest = await crypto.subtle.digest('SHA-256', enc.encode('adspyer-admin-salt-v1'));
  const salt = new Uint8Array(digest);
  const key = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 100_000 }, key, 256);
  return [...new Uint8Array(bits)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

admin.get('/check', async (c) => {
  return c.json({ admin: await requireAdmin(c) });
});

admin.post('/logout', (c) => {
  c.header('Set-Cookie', clearingCookie(ADMIN_COOKIE));
  return c.json({ ok: true });
});

admin.use('*', async (c, next) => {
  if (c.req.path.endsWith('/login') || c.req.path.endsWith('/check')) return next();
  if (!(await requireAdmin(c))) return jsonError('UNAUTHORIZED', 401);
  return next();
});

// ---------------- moderation ----------------

admin.get('/listings', async (c) => {
  const status = c.req.query('status') ?? 'pending';
  const limit = Math.min(100, parseInt(c.req.query('limit') ?? '50', 10) || 50);
  if (!['pending', 'approved', 'featured', 'rejected'].includes(status)) return jsonError('BAD_STATUS', 400);
  const { results } = await c.env.DB.prepare('SELECT * FROM listings WHERE status = ?1 ORDER BY created_at DESC LIMIT ?2').bind(status, limit).all();
  return c.json({ items: results ?? [] });
});

admin.post('/listings/:id/decide', async (c) => {
  const decision = ((await c.req.json().catch(() => ({}))) as { decision?: string }).decision;
  if (!['approved', 'rejected', 'featured', 'pending'].includes(decision ?? '')) return jsonError('BAD_DECISION', 400);
  const r = await c.env.DB.prepare("UPDATE listings SET status = ?1, decided_at = datetime('now') WHERE id = ?2")
    .bind(decision, c.req.param('id'))
    .run();
  if (!r.meta.changes) return jsonError('NOT_FOUND', 404);
  const admin = await requireAdmin(c);
  if (admin) await logEvent(c.env, 'admin', 'admin.decide', `${decision}:${c.req.param('id')}`);
  return c.json({ ok: true });
});

admin.get('/audit', async (c) => {
  if (!(await requireAdmin(c))) return jsonError('UNAUTHORIZED', 401);
  const limit = Math.min(200, parseInt(c.req.query('limit') ?? '100', 10) || 100);
  const events = await recentAudit(c.env, limit);
  return c.json({ items: events });
});

admin.delete('/listings/:id', async (c) => {
  await c.env.DB.prepare('DELETE FROM listings WHERE id = ?1').bind(c.req.param('id')).run();
  return c.json({ ok: true });
});

// ---------------- stats + infrastructure ----------------

admin.get('/stats', async (c) => {
  const count = async (sql: string) => (await c.env.DB.prepare(sql).first<{ n: number }>())?.n ?? 0;
  return c.json({
    users: await count('SELECT COUNT(*) AS n FROM users'),
    listings: {
      pending: await count("SELECT COUNT(*) AS n FROM listings WHERE status='pending'"),
      approved: await count("SELECT COUNT(*) AS n FROM listings WHERE status='approved'"),
      featured: await count("SELECT COUNT(*) AS n FROM listings WHERE status='featured'"),
      rejected: await count("SELECT COUNT(*) AS n FROM listings WHERE status='rejected'"),
    },
    savedHooks: await count('SELECT COUNT(*) AS n FROM saved_hooks'),
  });
});

admin.get('/pool', async (c) => {
  const apify = await poolStatus(c.env);
  const nim = await nimStatus(c.env);
  return c.json({ apify, nim });
});

// ---------------- private Apify key pool (managed from this panel) ----------------
// Keys are stored server-side in KV and never returned raw — masked only.

admin.get('/apify/keys', async (c) => {
  const { managed } = await getKeys(c.env);
  const envKeys = (c.env.APIFY_API_KEYS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  const status = await poolStatus(c.env);
  return c.json({
    managed: status
      ? {
          total: status.totalKeys,
          budgetUsdPerKey: status.budgetUsdPerKey,
          // REAL monthly spend straight from Apify (null = not readable yet — never invented)
          perKey: status.perKey.map((p) => ({
            masked: p.masked,
            usedToday: p.usedToday,
            runsTotal: p.runsTotal,
            runsThisMonth: p.runsThisMonth,
            usageUsd: p.usageUsd,
            overBudget: p.usageUsd != null && p.usageUsd >= status.budgetUsdPerKey,
            disabled: p.disabled,
            lastError: p.lastError ?? null,
          })),
        }
      : { total: 0, perKey: [] },
    envFallback: managed ? 0 : envKeys.length, // keys active from the (immutable) deployment secret
  });
});

admin.post('/apify/keys', async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as { keys?: unknown };
  const incoming: string[] = Array.isArray(body.keys) ? body.keys.filter((k): k is string => typeof k === 'string') : [];
  const valid = incoming.filter(plausibleKey).map((k) => k.trim());
  if (!valid.length) return jsonError('BAD_KEYS', 400);
  const { keys: existing, managed } = await getKeys(c.env);
  // env fallback keys are immutable; management applies to the stored pool
  const base = managed ? existing : [];
  const merged = [...new Set([...base, ...valid])].slice(0, MAX_POOL_KEYS);
  await saveKeys(c.env, merged);
  const added = merged.length - base.length;
  await logEvent(c.env, 'admin', 'admin.apify.keys.add', `+${added} → total ${merged.length}`);
  return c.json({ ok: true, total: merged.length });
});

admin.delete('/apify/keys/:masked', async (c) => {
  const { keys, managed } = await getKeys(c.env);
  if (!managed) return jsonError('NO_MANAGED_KEYS', 404);
  const masked = decodeURIComponent(c.req.param('masked'));
  const idx = keys.findIndex((k) => maskKey(k) === masked);
  if (idx < 0) return jsonError('NOT_FOUND', 404);
  keys.splice(idx, 1);
  await saveKeys(c.env, keys);
  await logEvent(c.env, 'admin', 'admin.apify.keys.remove', masked);
  return c.json({ ok: true, total: keys.length });
});

admin.post('/apify/keys/reset', async (c) => {
  await resetPoolState(c.env);
  await logEvent(c.env, 'admin', 'admin.apify.keys.reset', '');
  return c.json({ ok: true });
});

admin.get('/users', async (c) => {
  const { results } = await c.env.DB.prepare('SELECT id, email, name, provider, locale, consent_at, created_at FROM users ORDER BY created_at DESC LIMIT 100').all();
  return c.json({ items: results ?? [] });
});

registerAnalytics(admin);
