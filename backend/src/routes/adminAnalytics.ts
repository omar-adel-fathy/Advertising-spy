// Admin analytics endpoints — everything is derived from the D1 `events` log (see track.ts).
import { Hono } from 'hono';
import { Env } from '../env';
import { jsonError } from '../auth';

type A = Hono<{ Bindings: Env }>;

const rows = async <T = Record<string, any>>(c: any, sql: string, ...binds: unknown[]): Promise<T[]> =>
  ((await c.env.DB.prepare(sql).bind(...binds).all()).results ?? []) as T[];
const one = async (c: any, sql: string, ...binds: unknown[]): Promise<Record<string, any>> =>
  ((await c.env.DB.prepare(sql).bind(...binds).first()) ?? {}) as Record<string, any>;

function hostOf(ref: string | null): string {
  if (!ref) return '(direct)';
  try {
    return new URL(ref).host || '(direct)';
  } catch {
    return ref.slice(0, 60);
  }
}

const parse = (s: string | null | undefined): any => {
  try {
    return s ? JSON.parse(s) : {};
  } catch {
    return {};
  }
};

export function registerAnalytics(admin: A): void {
  admin.get('/analytics', async (c) => {
    const days = Math.min(180, Math.max(1, parseInt(c.req.query('days') ?? '7', 10) || 7));
    const since = `-${days} days`;
    const H = "ts >= datetime('now', ?1)";
    const human = "(device IS NULL OR device != 'bot')";

    const [totals, daily, features, topPages, refs, countries, devices, browsers, oses, queries, slow, errors, funnel, hours, langs, newUsers] = await Promise.all([
      one(
        c,
        `SELECT
          SUM(kind='pageview' AND ${human}) AS pageviews,
          COUNT(DISTINCT CASE WHEN kind IN ('pageview','hit') AND ${human} THEN visitor_id END) AS visitors,
          COUNT(DISTINCT CASE WHEN ${human} THEN session_id END) AS sessions,
          SUM(kind='hit' AND device='bot') AS bot_hits,
          SUM(kind='hit') AS page_loads,
          COUNT(DISTINCT user_id) AS active_users,
          SUM(kind='api') AS api_calls,
          SUM(status >= 400 AND status < 500 AND kind IN ('api','auth')) AS client_errors,
          SUM(status >= 500 OR kind='error') AS server_errors,
          AVG(CASE WHEN kind IN ('api','auth') THEN ms END) AS avg_ms,
          SUM(name='signup' AND status < 400) AS signups,
          SUM(name='login' AND status < 400) AS logins,
          SUM(name='login' AND status >= 400) AS failed_logins,
          SUM(name='search.ads' AND status < 400) AS ad_searches,
          SUM(name='search.people' AND status < 400) AS people_searches,
          SUM(name='agent.run' AND status < 400) AS agent_runs,
          SUM(name LIKE 'analysis.%' AND status < 400) AS analyses,
          SUM(name='brandkit.generate' AND status < 400) AS brandkits,
          SUM(name='hook.save' AND status < 400) AS hooks_saved,
          COUNT(*) AS events
         FROM events WHERE ${H}`,
        since,
      ),
      rows(
        c,
        `SELECT substr(ts,1,10) AS day,
          SUM(kind='pageview' AND ${human}) AS pageviews,
          COUNT(DISTINCT CASE WHEN kind IN ('pageview','hit') AND ${human} THEN visitor_id END) AS visitors,
          SUM(kind='api') AS api,
          SUM(name='signup' AND status < 400) AS signups,
          SUM(name IN ('search.ads','search.people') AND status < 400) AS searches,
          SUM(name='agent.run' AND status < 400) AS agent,
          SUM(status >= 500 OR kind='error') AS errors
         FROM events WHERE ${H} GROUP BY day ORDER BY day`,
        since,
      ),
      rows(
        c,
        `SELECT name, COUNT(*) AS n, SUM(status >= 400) AS failed, COUNT(DISTINCT user_id) AS users, ROUND(AVG(ms)) AS avg_ms
         FROM events WHERE ${H} AND kind IN ('api','auth') GROUP BY name ORDER BY n DESC LIMIT 40`,
        since,
      ),
      rows(c, `SELECT path, COUNT(*) AS n, COUNT(DISTINCT visitor_id) AS visitors FROM events WHERE ${H} AND kind='pageview' AND ${human} GROUP BY path ORDER BY n DESC LIMIT 25`, since),
      rows(c, `SELECT referrer, COUNT(*) AS n FROM events WHERE ${H} AND kind='hit' AND ${human} GROUP BY referrer ORDER BY n DESC LIMIT 200`, since),
      rows(c, `SELECT COALESCE(NULLIF(country,''),'??') AS k, COUNT(DISTINCT visitor_id) AS n, COUNT(*) AS events FROM events WHERE ${H} AND ${human} GROUP BY k ORDER BY n DESC LIMIT 25`, since),
      rows(c, `SELECT COALESCE(device,'?') AS k, COUNT(DISTINCT visitor_id) AS n FROM events WHERE ${H} AND kind IN ('pageview','hit') GROUP BY k ORDER BY n DESC`, since),
      rows(c, `SELECT COALESCE(NULLIF(browser,''),'?') AS k, COUNT(DISTINCT visitor_id) AS n FROM events WHERE ${H} AND ${human} AND kind IN ('pageview','hit') GROUP BY k ORDER BY n DESC`, since),
      rows(c, `SELECT COALESCE(NULLIF(os,''),'?') AS k, COUNT(DISTINCT visitor_id) AS n FROM events WHERE ${H} AND ${human} AND kind IN ('pageview','hit') GROUP BY k ORDER BY n DESC`, since),
      rows(c, `SELECT name, ts, email, country, detail FROM events WHERE ${H} AND name IN ('search.ads','search.people') ORDER BY id DESC LIMIT 400`, since),
      rows(c, `SELECT name, COUNT(*) AS n, ROUND(AVG(ms)) AS avg_ms, MAX(ms) AS max_ms FROM events WHERE ${H} AND kind = 'api' AND ms IS NOT NULL GROUP BY name ORDER BY avg_ms DESC LIMIT 10`, since),
      rows(c, `SELECT id, ts, kind, name, path, status, email, country, detail FROM events WHERE ${H} AND (status >= 500 OR kind='error') ORDER BY id DESC LIMIT 30`, since),
      one(
        c,
        `SELECT
          COUNT(DISTINCT CASE WHEN kind IN ('pageview','hit') AND ${human} THEN visitor_id END) AS visited,
          COUNT(DISTINCT CASE WHEN kind='pageview' AND path='/login' THEN visitor_id END) AS login_page,
          COUNT(DISTINCT CASE WHEN name IN ('signup','google.callback') AND status < 400 THEN COALESCE(user_id, visitor_id) END) AS signed_up,
          COUNT(DISTINCT CASE WHEN name='onboarding' AND status < 400 THEN user_id END) AS onboarded,
          COUNT(DISTINCT CASE WHEN name IN ('search.ads','search.people') AND status < 400 THEN user_id END) AS searched,
          COUNT(DISTINCT CASE WHEN name='agent.run' AND status < 400 THEN user_id END) AS used_agent,
          COUNT(DISTINCT CASE WHEN name IN ('hook.save','brandkit.generate') AND status < 400 THEN user_id END) AS saved_or_kit
         FROM events WHERE ${H}`,
        since,
      ),
      rows(c, `SELECT CAST(substr(ts,12,2) AS INTEGER) AS h, COUNT(*) AS n FROM events WHERE ${H} AND ${human} AND kind IN ('pageview','api') GROUP BY h ORDER BY h`, since),
      rows(c, `SELECT COALESCE(NULLIF(lang,''),'?') AS k, COUNT(DISTINCT visitor_id) AS n FROM events WHERE ${H} AND ${human} AND kind IN ('pageview','hit') GROUP BY k ORDER BY n DESC LIMIT 10`, since),
      one(c, `SELECT COUNT(*) AS n FROM users WHERE created_at >= datetime('now', ?1)`, since),
    ]);

    const refMap = new Map<string, number>();
    for (const r of refs) {
      const h = hostOf(r.referrer);
      refMap.set(h, (refMap.get(h) ?? 0) + (r.n as number));
    }

    const counts = new Map<string, { q: string; kind: string; platform: string; n: number }>();
    const recentQueries = queries.slice(0, 40).map((r) => {
      const d = parse(r.detail);
      return { at: r.ts, who: r.email ?? null, country: r.country, kind: r.name, platform: d.query?.platform ?? '', q: d.query?.q ?? '' };
    });
    for (const r of queries) {
      const d = parse(r.detail);
      const q = String(d.query?.q ?? '').trim().toLowerCase();
      if (!q) continue;
      const key = `${r.name}|${q}`;
      const cur = counts.get(key) ?? { q, kind: r.name, platform: String(d.query?.platform ?? ''), n: 0 };
      cur.n++;
      counts.set(key, cur);
    }

    return c.json({
      days,
      totals: { ...totals, new_users: newUsers.n ?? 0 },
      daily,
      features,
      topPages,
      referrers: [...refMap.entries()].map(([k, n]) => ({ k, n })).sort((a, b) => b.n - a.n).slice(0, 15),
      countries,
      devices,
      browsers,
      os: oses,
      langs,
      hours,
      topQueries: [...counts.values()].sort((a, b) => b.n - a.n).slice(0, 20),
      recentQueries,
      slowest: slow,
      errors,
      funnel,
    });
  });

  admin.get('/live', async (c) => {
    const [active, visitors] = await Promise.all([
      one(
        c,
        `SELECT COUNT(DISTINCT visitor_id) AS visitors, COUNT(DISTINCT user_id) AS users, COUNT(*) AS events
         FROM events WHERE ts >= datetime('now','-5 minutes') AND (device IS NULL OR device != 'bot')`,
      ),
      rows(
        c,
        `SELECT user_id, email, visitor_id, MAX(ts) AS last_seen, country, device, browser,
                (SELECT path FROM events e2 WHERE e2.visitor_id = e.visitor_id AND e2.kind='pageview' ORDER BY id DESC LIMIT 1) AS page
         FROM events e WHERE ts >= datetime('now','-5 minutes') AND visitor_id IS NOT NULL AND (device IS NULL OR device != 'bot')
         GROUP BY visitor_id ORDER BY last_seen DESC LIMIT 40`,
      ),
    ]);
    return c.json({ active, visitors });
  });

  admin.get('/events', async (c) => {
    const limit = Math.min(300, parseInt(c.req.query('limit') ?? '100', 10) || 100);
    const where: string[] = [];
    const binds: unknown[] = [];
    const bind = (v: unknown) => {
      binds.push(v);
      return `?${binds.length}`;
    };
    const kind = c.req.query('kind');
    const name = c.req.query('name');
    const user = c.req.query('user');
    const q = c.req.query('q');
    const country = c.req.query('country');
    const before = parseInt(c.req.query('before') ?? '0', 10) || 0;
    if (kind) where.push(`kind = ${bind(kind)}`);
    if (name) where.push(`name LIKE ${bind(`${name}%`)}`);
    if (user) where.push(`(user_id = ${bind(user)} OR email LIKE ${bind(`%${user}%`)})`);
    if (country) where.push(`country = ${bind(country.toUpperCase())}`);
    if (before) where.push(`id < ${bind(before)}`);
    if (q) {
      const p = bind(`%${q}%`);
      where.push(`(detail LIKE ${p} OR path LIKE ${p} OR ip LIKE ${p} OR visitor_id LIKE ${p})`);
    }
    const items = await rows(c, `SELECT id, ts, kind, name, path, method, status, ms, user_id, email, visitor_id, session_id, ip, country, city, region, device, browser, os, ua, referrer, lang, detail, (output IS NOT NULL) AS has_output FROM events ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY id DESC LIMIT ${limit}`, ...binds);
    return c.json({ items });
  });

  // searches / agent / analyses with their inputs + outputs
  admin.get('/results', async (c) => {
    const limit = Math.min(100, parseInt(c.req.query('limit') ?? '50', 10) || 50);
    const where: string[] = ['output IS NOT NULL'];
    const binds: unknown[] = [];
    const bind = (v: unknown) => {
      binds.push(v);
      return `?${binds.length}`;
    };
    const name = c.req.query('name');
    const user = c.req.query('user');
    const q = c.req.query('q');
    const before = parseInt(c.req.query('before') ?? '0', 10) || 0;
    if (name) where.push(`name LIKE ${bind(`${name}%`)}`);
    if (user) where.push(`(user_id = ${bind(user)} OR email LIKE ${bind(`%${user}%`)})`);
    if (before) where.push(`id < ${bind(before)}`);
    if (q) {
      const p = bind(`%${q}%`);
      where.push(`(detail LIKE ${p} OR output LIKE ${p})`);
    }
    const items = await rows(
      c,
      `SELECT id, ts, name, email, user_id, country, city, status, ms, detail, length(output) AS out_len FROM events WHERE ${where.join(' AND ')} ORDER BY id DESC LIMIT ${limit}`,
      ...binds,
    );
    return c.json({ items });
  });

  admin.get('/event/:id', async (c) => {
    const e = await one(c, 'SELECT * FROM events WHERE id = ?1', Number(c.req.param('id')));
    if (!e.id) return jsonError('NOT_FOUND', 404);
    return c.json({ event: e, input: parse(e.detail), output: e.output ? parse(e.output) : null });
  });

  // chronological trail for one user or one anonymous visitor (oldest first)
  admin.get('/journey', async (c) => {
    const user = c.req.query('user');
    const visitor = c.req.query('visitor');
    if (!user && !visitor) return jsonError('MISSING_TARGET', 400);
    const items = await rows(
      c,
      `SELECT * FROM (SELECT id, ts, kind, name, path, status, ms, user_id, email, visitor_id, session_id, country, city, device, browser, referrer, detail, (output IS NOT NULL) AS has_output
         FROM events WHERE ${user ? 'user_id = ?1' : 'visitor_id = ?1'} AND name NOT IN ('time_on_page') ORDER BY id DESC LIMIT 600) ORDER BY id ASC`,
      user ?? visitor,
    );
    return c.json({ items });
  });

  admin.get('/people', async (c) => {
    const items = await rows(
      c,
      `SELECT u.id, u.email, u.name, u.picture, u.provider, u.locale, u.consent_at, u.created_at,
          (SELECT MAX(ts) FROM events e WHERE e.user_id = u.id) AS last_seen,
          (SELECT COUNT(*) FROM events e WHERE e.user_id = u.id AND e.kind = 'api') AS actions,
          (SELECT COUNT(*) FROM events e WHERE e.user_id = u.id AND e.name = 'login' AND e.status < 400) AS logins,
          (SELECT COUNT(*) FROM events e WHERE e.user_id = u.id AND e.name IN ('search.ads','search.people') AND e.status < 400) AS searches,
          (SELECT COUNT(*) FROM events e WHERE e.user_id = u.id AND e.name = 'agent.run' AND e.status < 400) AS agent_runs,
          (SELECT COUNT(*) FROM events e WHERE e.user_id = u.id AND e.name LIKE 'analysis.%' AND e.status < 400) AS analyses,
          (SELECT COUNT(*) FROM saved_hooks s WHERE s.user_id = u.id) AS saved,
          (SELECT country FROM events e WHERE e.user_id = u.id AND e.country != '' ORDER BY id DESC LIMIT 1) AS country,
          (SELECT device FROM events e WHERE e.user_id = u.id AND e.device IS NOT NULL ORDER BY id DESC LIMIT 1) AS device,
          COALESCE(o.done, 0) AS onboarded,
          json_extract(b.payload, '$.name') AS brand_name,
          json_extract(b.payload, '$.niche') AS brand_niche
       FROM users u LEFT JOIN onboarding o ON o.user_id = u.id LEFT JOIN brands b ON b.user_id = u.id
       ORDER BY COALESCE((SELECT MAX(ts) FROM events e WHERE e.user_id = u.id), u.created_at) DESC LIMIT 500`,
    );
    return c.json({ items });
  });

  admin.get('/people/:id', async (c) => {
    const id = c.req.param('id');
    const user = await one(c, 'SELECT id, email, name, picture, provider, locale, consent_at, created_at FROM users WHERE id = ?1', id);
    if (!user.id) return jsonError('NOT_FOUND', 404);
    const [brand, memory, saved, timeline, usage, devices, byName, chats] = await Promise.all([
      one(c, 'SELECT payload, updated_at FROM brands WHERE user_id = ?1', id),
      rows(c, 'SELECT note, created_at FROM agent_memory WHERE user_id = ?1 ORDER BY id DESC LIMIT 30', id),
      rows(c, 'SELECT payload, created_at FROM saved_hooks WHERE user_id = ?1 ORDER BY id DESC LIMIT 30', id),
      rows(c, 'SELECT id, ts, kind, name, path, status, ms, country, city, device, browser, os, ip, detail FROM events WHERE user_id = ?1 ORDER BY id DESC LIMIT 300', id),
      one(c, 'SELECT COUNT(*) AS events, MIN(ts) AS first_seen, MAX(ts) AS last_seen, COUNT(DISTINCT session_id) AS sessions, COUNT(DISTINCT substr(ts,1,10)) AS active_days FROM events WHERE user_id = ?1', id),
      rows(c, "SELECT ip, country, city, device, browser, os, COUNT(*) AS n, MAX(ts) AS last FROM events WHERE user_id = ?1 AND ip IS NOT NULL AND ip != '' GROUP BY ip, device, browser ORDER BY last DESC LIMIT 10", id),
      rows(c, "SELECT name, COUNT(*) AS n FROM events WHERE user_id = ?1 AND kind IN ('api','auth') GROUP BY name ORDER BY n DESC", id),
      rows(c, 'SELECT id, title, messages, updated_at FROM agent_chats WHERE user_id = ?1 ORDER BY updated_at DESC LIMIT 20', id).catch(() => []),
    ]);
    return c.json({
      user,
      brand: brand.payload ? parse(brand.payload) : null,
      memory,
      saved: saved.map((s) => ({ ...parse(s.payload), savedAt: s.created_at })),
      timeline,
      usage,
      devices,
      byName,
      chats: chats.map((ch: any) => ({ id: ch.id, title: ch.title, updated_at: ch.updated_at, messages: parse(ch.messages) })),
    });
  });
}
