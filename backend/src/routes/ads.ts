// /api/ads/* — moderated public feed of harvested ads + harvest endpoint for admin
import { Hono } from 'hono';
import { Env } from '../env';
import { cachedRun, actorForPlatform, apifyCacheTtlSec, hasApifyKeys } from '../apify';
import { dailyUsage, incrUsage } from '../db';
import { logEvent } from '../audit';
import { jsonError, readSession, verifyAdminToken } from '../auth';
import { MediaItem, RawItem, normalizeItems, buildInput, storeListings } from './spy';

export const ads = new Hono<{ Bindings: Env }>();

export interface ListingRow {
  id: string;
  source: string;
  type: string;
  content_type: string;
  thumbnail: string;
  title: string;
  author: string;
  caption: string;
  hook: string;
  niche: string;
  url: string;
  metrics: string;
  published_at: string | null;
  status: string;
  created_at: string;
  /** JSON: videoUrl, media[], avatar, link, cta, runningDays… (migration 0007) */
  extra?: string;
}

function rowToItem(r: unknown): MediaItem {
  const row = r as unknown as ListingRow;
  return {
    id: row.id,
    source: row.source as MediaItem['source'],
    type: (row.type === 'image' ? 'image' : 'video') as MediaItem['type'],
    contentType: row.content_type,
    thumbnail: row.thumbnail,
    title: row.title,
    author: row.author,
    caption: row.caption,
    hook: row.hook,
    niche: row.niche,
    url: row.url,
    metrics: safeMetrics(row.metrics),
    publishedAt: row.published_at ?? row.created_at,
    status: row.status,
    ...safeExtra(row.extra),
  };
}

function safeExtra(raw: string | undefined): Partial<MediaItem> {
  if (!raw) return {};
  try {
    const o = JSON.parse(raw) as Partial<MediaItem>;
    const out: Partial<MediaItem> = {};
    if (typeof o.videoUrl === 'string' && o.videoUrl) out.videoUrl = o.videoUrl;
    if (Array.isArray(o.media) && o.media.length) out.media = o.media.filter((m) => m && typeof m.url === 'string');
    for (const k of ['avatar', 'link', 'cta'] as const) if (typeof o[k] === 'string' && o[k]) out[k] = o[k];
    if (typeof o.runningDays === 'number') out.runningDays = o.runningDays;
    if (typeof o.active === 'boolean') out.active = o.active;
    if (typeof o.organic === 'boolean') out.organic = o.organic;
    if (Array.isArray(o.platforms)) out.platforms = o.platforms.map(String);
    return out;
  } catch {
    return {};
  }
}

function safeMetrics(m: string): MediaItem['metrics'] {
  try {
    const o = JSON.parse(m) as Partial<MediaItem['metrics']>;
    return { views: o.views ?? 0, likes: o.likes ?? 0, comments: o.comments ?? 0, shares: o.shares ?? 0, saves: o.saves ?? 0 };
  } catch {
    return { views: 0, likes: 0, comments: 0, shares: 0, saves: 0 };
  }
}

// Public feed: featured first, then approved, then the user-scrubbed 'pending'
ads.get('/feed', async (c) => {
  const niche = (c.req.query('niche') ?? '').trim();
  const source = (c.req.query('source') ?? '').trim();
  const limit = Math.min(60, parseInt(c.req.query('limit') ?? '30', 10) || 30);
  // user-scrubbed harvests land as 'pending'; they ARE real ads, so the feed
  // shows them with an "in review" badge instead of hiding behind placeholders
  const params: string[] = ['featured', 'approved', 'pending'];
  let next = 4;
  let sql = `SELECT * FROM listings WHERE (status = ?1 OR status = ?2 OR status = ?3)`;
  if (niche) {
    sql += ` AND niche = ?${next++}`;
    params.push(niche);
  }
  if (source) {
    sql += ` AND source = ?${next++}`;
    params.push(source);
  }
  sql += ` ORDER BY CASE status WHEN 'featured' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END, created_at DESC LIMIT ?${next++}`;
  params.push(String(limit));
  const stmt = c.env.DB.prepare(sql).bind(...params);
  const { results } = await stmt.all();
  return c.json({ items: (results ?? []).map((r) => rowToItem(r)) });
});

ads.get('/filters', async (c) => {
  const niches = await c.env.DB.prepare(`SELECT DISTINCT niche FROM listings WHERE status IN ('approved','featured') AND niche != '' LIMIT 40`).all();
  const sources = await c.env.DB.prepare(`SELECT DISTINCT source FROM listings WHERE status IN ('approved','featured')`).all();
  return c.json({ niches: (niches.results ?? []).map((r: any) => r.niche), sources: (sources.results ?? []).map((r: any) => r.source) });
});

// Harvest: pulls fresh items by niche straight from the platforms via Apify.
// Auth: admin key OR logged-in user within their daily cap. Items are auto-approved (no manual moderation queue).
ads.post('/harvest', async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as { platform?: string; niche?: string; query?: string };
  const platform = (body.platform ?? 'tiktok').toLowerCase();
  if (!['tiktok', 'instagram', 'youtube', 'meta'].includes(platform)) return jsonError('BAD_PLATFORM', 400);
  const niche = (body.niche ?? '').trim().slice(0, 60);
  const query = (body.query ?? body.niche ?? '').trim();
  if (!query) return jsonError('MISSING_QUERY', 400);

  // authorization: admin cookie or logged-in user with remaining cap
  let isAdmin = false;
  let userSub: string | null = null;
  const cookie = c.req.raw.headers.get('Cookie') ?? '';
  const adminToken = cookie.split(';').find((s) => s.trim().startsWith('adspyer_admin='));
  if (adminToken) isAdmin = await verifyAdminToken(adminToken.split('=').slice(1).join('='), c.env);
  if (!isAdmin) {
    const s = await readSession(c.req.raw, c.env);
    if (!s) return jsonError('UNAUTHORIZED', 401);
    userSub = s.sub;
    const used = await dailyUsage(c.env, s.sub, 'harvest');
    const cap = parseInt(c.env.DAILY_HARVEST ?? '5', 10);
    if (used >= cap) return jsonError('HARVEST_LIMIT', 429);
    await incrUsage(c.env, s.sub, 'harvest');
  }
  await logEvent(c.env, isAdmin ? 'admin' : userSub ?? 'anonymous', 'ads.harvest', `${platform}:${query}`);

  if (!(await hasApifyKeys(c.env))) return jsonError('NO_APIFY_KEYS', 501);

  const actorId = actorForPlatform(c.env, platform);
  const run = await cachedRun<unknown[]>(c.env, actorId, buildInput(c.env, platform, query), apifyCacheTtlSec(c.env, 6));
  if (!run.ok || !run.items) return jsonError(run.error === 'ALL_KEYS_EXHAUSTED' ? 'APIFY_POOL_FAILED' : (run.error ?? 'APIFY_FAILED'), run.error === 'ALL_KEYS_EXHAUSTED' ? 503 : 502);

  const items = normalizeItems(
    platform as MediaItem['source'],
    Array.isArray(run.items) ? (run.items as RawItem[]) : [],
  ).slice(0, 30);

  await storeListings(c.env, items, niche, isAdmin ? 'admin' : userSub);
  return c.json({ ok: true, harvested: items.length });
});
