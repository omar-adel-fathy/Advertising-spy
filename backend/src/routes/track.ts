// POST /api/track — client beacon: page views, UI events, JS errors, time-on-page.
import { Hono } from 'hono';
import { Env } from '../env';
import { readSession } from '../auth';
import { clientInfo, writeEvent, TrackRow } from '../track';

export const track = new Hono<{ Bindings: Env }>();

const KINDS = new Set(['pageview', 'event', 'error']);

track.post('/', async (c) => {
  const raw = await c.req.text();
  if (raw.length > 30_000) return c.json({ ok: false }, 413);
  let body: any;
  try {
    body = JSON.parse(raw);
  } catch {
    return c.json({ ok: false }, 400);
  }
  const session = await readSession(c.req.raw, c.env);
  const client = clientInfo(c.req.raw);
  const list: any[] = Array.isArray(body?.events) ? body.events.slice(0, 20) : [];
  const jobs: Promise<void>[] = [];
  for (const e of list) {
    if (!KINDS.has(e?.kind)) continue;
    const row: TrackRow = {
      kind: e.kind,
      name: String(e.name ?? e.kind),
      path: String(e.path ?? '').slice(0, 300),
      user_id: session?.sub ?? null,
      email: session?.email ?? null,
      visitor_id: String(body.vid ?? ''),
      session_id: String(body.sid ?? ''),
      referrer: e.ref ? String(e.ref) : null,
      lang: body.lang ? String(body.lang).slice(0, 12) : null,
      detail: e.detail ?? null,
    };
    jobs.push(writeEvent(c.env, client, row));
  }
  if (Math.random() < 0.01) {
    // retention: keep 180 days of raw events
    jobs.push(c.env.DB.prepare("DELETE FROM events WHERE ts < datetime('now','-180 days')").run().then(() => undefined).catch(() => undefined));
    // results are the heavy part — keep 60 days, inputs/metadata live on
    jobs.push(c.env.DB.prepare("UPDATE events SET output = NULL WHERE output IS NOT NULL AND ts < datetime('now','-60 days')").run().then(() => undefined).catch(() => undefined));
  }
  c.executionCtx.waitUntil(Promise.all(jobs));
  return c.json({ ok: true });
});
