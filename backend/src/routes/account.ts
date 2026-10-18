// /api/account/* — saved hooks, brand profile, onboarding state (per user, D1)
import { Hono } from 'hono';
import { Env } from '../env';
import { getUserById, setConsent } from '../db';
import { jsonError, readSession } from '../auth';

export const account = new Hono<{ Bindings: Env }>();

async function requireUser(c: any) {
  const s = await readSession(c.req.raw, c.env);
  if (!s) return null;
  return getUserById(c.env.DB, s.sub);
}

// ------------------------------------------------------------- saved hooks
account.get('/saved', async (c) => {
  const user = await requireUser(c);
  if (!user) return jsonError('UNAUTHORIZED', 401);
  const { results } = await c.env.DB.prepare(
    'SELECT id, payload, created_at FROM saved_hooks WHERE user_id = ?1 ORDER BY id DESC LIMIT 200',
  )
    .bind(user.id)
    .all();
  return c.json({
    items: (results ?? []).map((r: any) => ({ id: String(r.id), savedAt: r.created_at, ...(JSON.parse(r.payload) as object) })),
  });
});

account.post('/saved', async (c) => {
  const user = await requireUser(c);
  if (!user) return jsonError('UNAUTHORIZED', 401);
  const payload = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
  payload.savedAt = new Date().toISOString();
  // saves now carry the whole creative (media URLs, metrics…) so Saved can show it — bound the row size
  let json = JSON.stringify(payload);
  if (json.length > 24_000) {
    delete payload.item;
    json = JSON.stringify(payload);
  }
  if (json.length > 24_000) return jsonError('TOO_LARGE', 413);
  const r = await c.env.DB.prepare('INSERT INTO saved_hooks (user_id, payload) VALUES (?1, ?2)').bind(user.id, json).run();
  return c.json({ ok: true, id: String(r.meta.last_row_id) });
});

account.delete('/saved/:id', async (c) => {
  const user = await requireUser(c);
  if (!user) return jsonError('UNAUTHORIZED', 401);
  await c.env.DB.prepare('DELETE FROM saved_hooks WHERE id = ?1 AND user_id = ?2').bind(Number(c.req.param('id')), user.id).run();
  return c.json({ ok: true });
});

// ------------------------------------------------------------- brand
account.get('/brand', async (c) => {
  const user = await requireUser(c);
  if (!user) return jsonError('UNAUTHORIZED', 401);
  const row = await c.env.DB.prepare('SELECT payload FROM brands WHERE user_id = ?1').bind(user.id).first();
  return c.json({ brand: row ? (JSON.parse(row.payload as string) as unknown) : null });
});

account.put('/brand', async (c) => {
  const user = await requireUser(c);
  if (!user) return jsonError('UNAUTHORIZED', 401);
  const brand = (await c.req.json().catch(() => ({}))) as object;
  await c.env.DB
    .prepare(
      `INSERT INTO brands (user_id, payload, updated_at) VALUES (?1, ?2, datetime('now'))
       ON CONFLICT(user_id) DO UPDATE SET payload = ?2, updated_at = datetime('now')`,
    )
    .bind(user.id, JSON.stringify(brand))
    .run();
  return c.json({ ok: true });
});

// ------------------------------------------------------------- onboarding + consent
account.post('/onboarding', async (c) => {
  const user = await requireUser(c);
  if (!user) return jsonError('UNAUTHORIZED', 401);
  const body = (await c.req.json().catch(() => ({}))) as { done?: boolean; consent?: boolean };
  if (body.done) {
    await c.env.DB
      .prepare('INSERT INTO onboarding (user_id, done, step) VALUES (?1, 1, 4) ON CONFLICT(user_id) DO UPDATE SET done = 1, step = 4')
      .bind(user.id)
      .run();
  }
  if (body.consent === true) await setConsent(c.env.DB, user.id);
  const row = await c.env.DB.prepare('SELECT done FROM onboarding WHERE user_id = ?1').bind(user.id).first();
  return c.json({ ok: true, done: Boolean(row?.done) });
});

account.get('/onboarding', async (c) => {
  const user = await requireUser(c);
  if (!user) return jsonError('UNAUTHORIZED', 401);
  const row = await c.env.DB.prepare('SELECT done FROM onboarding WHERE user_id = ?1').bind(user.id).first();
  return c.json({ done: Boolean(row?.done) });
});
