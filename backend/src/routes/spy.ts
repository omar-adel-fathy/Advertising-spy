// /api/spy/* — competitor lookup per platform via Apify (all platforms, one pipeline)
import { Hono } from 'hono';
import { Env, Platform } from '../env';
import { cachedRun, actorForPlatform, apifyCacheTtlSec, hasApifyKeys } from '../apify';
import { dailyUsage, incrUsage } from '../db';
import { logEvent } from '../audit';
import { jsonError, readSession } from '../auth';

export const spy = new Hono<{ Bindings: Env }>();

export interface MediaItem {
  id: string;
  source: Platform;
  type: 'video' | 'image';
  contentType: string;
  thumbnail: string;
  title: string;
  author: string;
  caption: string;
  hook: string;
  niche: string;
  url: string;
  metrics: { views: number; likes: number; comments: number; shares: number; saves: number };
  publishedAt: string;
  /** moderation state on stored listings (rowToItem sets it; scraper items leave it off) */
  status?: string;
}

/** Actor input templates; originals can be overridden with APIFY_INPUT_<PLATFORM> JSON containing {QUERY}.
 * All shapes verified against each actor's live Input schema on apify.com (2026-10):
 *  - clockworks/tiktok-scraper: searchQueries / profiles + profileScrapeSections + resultsPerPage
 *  - apify/instagram-scraper: directUrls (URLs win over search) / search+searchType, resultsType posts
 *  - api-ninja/youtube-search-scraper: query + maxResults + type video
 *  - apify/facebook-ads-scraper: startUrls = Ad Library keyword search URL + resultsLimit
 * Pull sizes are deliberately SMALL (12-15): Ad Library and PPR actors bill per
 * item, and the free-credit pool is the scarcest resource in the product. */
export function buildInput(env: Env, platform: string, query: string, intent: 'ads' | 'accounts' = 'ads'): Record<string, unknown> {
  const raw = query.trim();
  const q = raw.replace(/^@/, '').trim();
  const isHandle = /^[\w.\-]{2,60}$/.test(q) && raw.startsWith('@');
  const override = (env as unknown as Record<string, string | undefined>)[`APIFY_INPUT_${platform.toUpperCase()}`];
  if (override) {
    try {
      const tpl = JSON.parse(override) as Record<string, unknown>;
      const s = JSON.stringify(tpl).replaceAll('{QUERY}', q).replaceAll('{RAWQUERY}', raw);
      return JSON.parse(s) as Record<string, unknown>;
    } catch {
      /* fall back to defaults */
    }
  }
  switch (platform) {
    case 'tiktok':
      // profiles only when the query is an explicit @handle; otherwise Top search
      // (searchSection '' = Top, which mixes videos and profiles per the schema example)
      return isHandle
        ? { profiles: [q], profileScrapeSections: ['videos'], profileSorting: 'latest', resultsPerPage: 12, excludePinnedPosts: false }
        : { searchQueries: [raw], searchSection: '', resultsPerPage: 12, maxProfilesPerQuery: intent === 'accounts' ? 4 : 2 };
    case 'instagram': {
      // directUrls wins over search in the actor, so map query kinds explicitly
      if (raw.startsWith('#')) return { directUrls: [`https://www.instagram.com/explore/tags/${q}/`], resultsType: 'posts', resultsLimit: 12, addParentData: true };
      if (intent === 'accounts') return { search: q, searchType: 'user', searchLimit: 8 };
      if (isHandle) return { directUrls: [`https://www.instagram.com/${q}/`], resultsType: 'posts', resultsLimit: 12, addParentData: true };
      if (!raw.includes(' ')) return { directUrls: [`https://www.instagram.com/${q}/`], resultsType: 'posts', resultsLimit: 12, addParentData: true };
      return { search: q, searchType: 'hashtag', searchLimit: 12, addParentData: true };
    }
    case 'youtube':
      return { query: raw, maxResults: 12, type: 'video' };
    case 'meta':
      return {
        startUrls: [
          `https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=ALL&media_type=all&search_type=keyword_unified&q=${encodeURIComponent(raw)}`,
        ],
        resultsLimit: 15,
      };
    default:
      return { searchQueries: [raw], resultsPerPage: 12 };
  }
}

export interface RawItem {
  id?: string | number | null;
  text?: string;
  caption?: string;
  body?: string;
  title?: string;
  fullText?: string;
  description?: string;
  previewImageUrl?: string;
  thumbnail?: string | { url?: string }[];
  thumbnail_url?: string;
  image?: string;
  cover?: string;
  authorMeta?: { name?: string; nickName?: string; uniqueId?: string };
  author?: { username?: string; fullName?: string; handle?: string } | string;
  channelTitle?: string;
  channelTitleText?: string;
  createTime?: string | number;
  createTimeISO?: string;
  publishedAt?: string;
  date_posted?: string;
  dateTime?: string;
  timestamp?: string;
  publishDate?: string;
  viewCount?: number | string;
  views?: number;
  playCount?: number;
  plays?: number;
  videoViewCount?: number;
  videoPlayCount?: number;
  likes?: number;
  likeCount?: number;
  diggCount?: number;
  likesCount?: number;
  comments?: number;
  commentCount?: number;
  commentsCount?: number;
  shares?: number;
  shareCount?: number;
  saves?: number;
  saveCount?: number;
  collectCount?: number;
  contentUrl?: string;
  url?: string;
  webUrl?: string;
  webVideoUrl?: string;
  videoMeta?: { coverUrl?: string; originalCoverUrl?: string };
  ownerUsername?: string;
  shortCode?: string;
  videoId?: string;
  displayUrl?: string;
  type?: string;
  productType?: string;
  videoHdUrl?: string;
  videoPreviewImageUrl?: string;
  pageName?: string;
  adArchiveId?: string | number;
  adArchiveID?: string | number;
  displayFormat?: string;
  snapshot?: {
    pageProfileUri?: string;
    body?: { text?: string };
    cards?: {
      body?: string;
      title?: string;
      originalImageUrl?: string;
      resizedImageUrl?: string;
      videoPreviewImageUrl?: string;
    }[];
    images?: { original_image_url?: string; resized_image_url?: string; url?: string }[];
    videos?: { videoHdUrl?: string; videoSdUrl?: string; videoPreviewImageUrl?: string }[];
    displayFormat?: string;
  };
  ad_snapshot_body?: { body?: { text?: string } };
  video_play_count?: number;
  startDateFormatted?: string;
}

function num(v: unknown): number {
  const n = typeof v === 'string' ? parseInt(v.replace(/[^\d]/g, ''), 10) : typeof v === 'number' ? v : NaN;
  return Number.isFinite(n) ? n : 0;
}

function firstStr(o: object, keys: string[]): string {
  const rec = o as Record<string, unknown>;
  for (const k of keys) {
    const v = (o as Record<string, unknown>)[k];
    if (typeof v === 'string' && v.trim()) return v;
  }
  return '';
}

function thumbOf(it: RawItem): string {
  if (it.videoMeta?.coverUrl || it.videoMeta?.originalCoverUrl) return it.videoMeta.originalCoverUrl ?? it.videoMeta.coverUrl ?? '';
  if (Array.isArray(it.thumbnail)) return it.thumbnail[0]?.url ?? '';
  if (typeof it.thumbnail === 'string' && it.thumbnail) return it.thumbnail;
  const t = firstStr(it, ['thumbnail_url', 'previewImageUrl', 'displayUrl', 'image', 'cover', 'videoPreviewImageUrl']);
  if (t) return t;
  // Meta ad library: snapshot.images[].original_image_url, then video previews
  const snap = it.snapshot;
  if (snap) {
    const img = snap.images?.find((i) => i.original_image_url ?? i.resized_image_url ?? i.url);
    if (img) return img.original_image_url ?? img.resized_image_url ?? img.url ?? '';
    const vid = snap.videos?.[0];
    if (vid?.videoPreviewImageUrl) return vid.videoPreviewImageUrl;
    // card/carousel creatives: images and video previews live on the cards
    const card = snap.cards?.find((cd) => cd.originalImageUrl || cd.resizedImageUrl || cd.videoPreviewImageUrl);
    if (card) return card.originalImageUrl || card.resizedImageUrl || card.videoPreviewImageUrl || '';
  }
  const nested = (it.authorMeta as unknown as { ytThumbnail?: string }) ?? {};
  return nested.ytThumbnail ?? '';
}

function extractHookText(it: RawItem): string {
  const body = it.snapshot?.body?.text ?? it.ad_snapshot_body?.body?.text;
  if (body) return body;
  // carousel ads keep their copy on the first card when snapshot.body is empty
  return it.snapshot?.cards?.[0]?.body ?? it.text ?? it.caption ?? it.title ?? it.description ?? it.fullText ?? '';
}

/** Best-effort handle/name extraction for the reverse (people) search. */
function extractHandle(it: RawItem): string {
  const author = it.author;
  const username =
    typeof author === 'string' && author.trim() ? author : typeof author === 'object' && author !== null ? (author.username ?? author.handle ?? author.fullName ?? '') : '';
  const viaMeta = it.authorMeta?.uniqueId ?? it.authorMeta?.name ?? '';
  const viaOwner = it.ownerUsername ?? '';
  const viaChannel = it.channelTitle ?? it.channelTitleText ?? '';
  // Meta Ad Library: the page profile URL carries the clean alias ("sephora")
  // while pageName may contain spaces — prefer the alias when present.
  const viaPageUri = it.snapshot?.pageProfileUri?.match(/facebook\.com\/([^/?]+)/)?.[1] ?? '';
  const viaPage = it.pageName ?? '';
  const h = (username || viaMeta || viaOwner || viaChannel || viaPageUri || viaPage).trim();
  return h.replace(/^@+/, '').trim();
}

/** Normalizes any platform dump into MediaItem[]. Tolerant by design. */
export function normalizeItems(platform: Platform, items: RawItem[]): MediaItem[] {
  const out: MediaItem[] = [];
  for (const it of items) {
    const id = String(
      it.id ?? it.shortCode ?? it.videoId ?? it.adArchiveId ?? it.adArchiveID ?? crypto.randomUUID().slice(0, 12),
    );
    const caption = extractHookText(it);
    const thumb = thumbOf(it);
    if (!caption && !thumb) continue;
    const m = {
      views: num(it.viewCount ?? it.views ?? it.playCount ?? it.plays ?? it.videoViewCount ?? it.videoPlayCount ?? it.video_play_count),
      likes: num(it.likes ?? it.likeCount ?? it.diggCount ?? it.likesCount),
      comments: num(it.comments ?? it.commentCount ?? it.commentsCount),
      shares: num(it.shares ?? it.shareCount),
      saves: num(it.saves ?? it.saveCount ?? it.collectCount),
    };
    // junk guard: search results mix in PROFILE rows (avatar photo, no copy, no
    // metrics). Real creatives always carry copy (Meta/UGC) or real engagement.
    if (!caption && !(thumb && (m.views || m.likes || m.comments || m.shares || m.saves))) continue;
    const author =
      (typeof it.author === 'string' && it.author.trim() ? it.author : '') ||
      firstStr(it, ['channelTitle']) ||
      (it.authorMeta?.name ?? it.authorMeta?.uniqueId ?? '') ||
      (typeof it.author === 'object' && it.author ? it.author.username ?? it.author.fullName ?? it.author.handle ?? '' : '') ||
      it.ownerUsername ||
      it.pageName ||
      '';
    const rawType = it.snapshot?.displayFormat ?? it.displayFormat ?? it.type ?? it.productType ?? '';
    out.push({
      id: `${platform}:${id}`,
      source: platform,
      type: (platform === 'meta' ? (String(rawType).toLowerCase().includes('video') ? 'video' : 'image') : 'video') as MediaItem['type'],
      contentType: 'sales',
      thumbnail: thumb,
      title: firstStr(it, ['title', 'description', 'name']) || caption.slice(0, 80),
      author: String(author),
      caption,
      hook: caption.slice(0, 140),
      niche: '',
      url:
        firstStr(it, ['url', 'contentUrl', 'webUrl', 'webVideoUrl']) ||
        (it.videoId ? `https://www.youtube.com/watch?v=${it.videoId}` : '') ||
        (it.shortCode ? `https://instagram.com/p/${it.shortCode}` : ''),
      metrics: m,
      publishedAt: isoPublished(it),
    });
  }
  return out;
}

function isoPublished(it: RawItem): string {
  const raw = firstStr(it, ['publishedAt', 'date_posted', 'dateTime', 'timestamp', 'publishDate', 'createTimeISO', 'startDateFormatted']);
  if (raw) {
    const d = Date.parse(raw);
    if (Number.isFinite(d)) return new Date(d).toISOString();
  }
  if (typeof it.createTime === 'number') return new Date(it.createTime * 1000).toISOString();
  if (typeof it.createTime === 'string') {
    const d = Date.parse(it.createTime) || (num(it.createTime) ? num(it.createTime) * 1000 : NaN);
    if (Number.isFinite(d)) return new Date(d).toISOString();
  }
  return new Date().toISOString();
}

spy.get('/lookup', async (c) => {
  const s = await readSession(c.req.raw, c.env);
  if (!s) return jsonError('UNAUTHORIZED', 401);
  await logEvent(c.env, s.sub, 'spy.lookup', `${c.req.query('platform') ?? ''}:${c.req.query('q') ?? ''}`);

  const platform = (c.req.query('platform') ?? '') as Platform;
  const q = (c.req.query('q') ?? '').trim();
  if (!['tiktok', 'instagram', 'youtube', 'meta'].includes(platform)) return jsonError('BAD_PLATFORM', 400);
  if (!q) return jsonError('MISSING_QUERY', 400);

  const used = await dailyUsage(c.env, s.sub, 'scoop');
  const cap = parseInt(c.env.DAILY_SCOOPS ?? '10', 10);
  if (used >= cap) return jsonError('SCOOP_LIMIT', 429);

  const cacheKey = `spy:lookup:${platform}:${q.toLowerCase()}`;
  const hit = await c.env.CACHE.get(cacheKey);
  if (hit) {
    await incrUsage(c.env, s.sub, 'scoop');
    return c.json({ items: JSON.parse(hit) as MediaItem[], cached: true, remainingToday: Math.max(0, cap - used - 1) });
  }

  // Works with admin-managed (KV) keys OR the env secret pool.
  if (!(await hasApifyKeys(c.env))) return jsonError('NO_APIFY_KEYS', 501);

  const actorId = actorForPlatform(c.env, platform);
  // Meta Ad Library runs surface results only at the end — give them the max
  // run-sync window (Apify caps `timeout` at 300s); fast scrapers stay at 240s.
  const run = await cachedRun<RawItem[]>(
    c.env,
    actorId,
    buildInput(c.env, platform, q),
    apifyCacheTtlSec(c.env, 6),
    platform === 'meta' ? { timeoutSec: 300 } : undefined,
  );
  if (!run.ok || !run.items) {
    // keys configured but every run failed ≠ "not configured" — tell the truth
    if (run.error === 'ALL_KEYS_EXHAUSTED') return jsonError('APIFY_POOL_FAILED', 503);
    if (run.error === 'APIFY_BAD_JSON') return jsonError('APIFY_BAD_JSON', 502);
    return jsonError(run.error ?? 'APIFY_FAILED', 502);
  }

  await incrUsage(c.env, s.sub, 'scoop');
  const items = normalizeItems(platform, Array.isArray(run.items) ? run.items : (run.items as unknown as { data?: RawItem[] }).data ?? [])
    .sort((a, b) => b.metrics.views - a.metrics.views)
    .slice(0, 30);
  await c.env.CACHE.put(cacheKey, JSON.stringify(items), { expirationTtl: apifyCacheTtlSec(c.env, 6) });
  return c.json({ items, cached: false, remainingToday: Math.max(0, cap - used - 1) });
});

/** Reverse search — given a name/handle, list accounts that use it.
 * With `platform=<p>` only that platform's actor runs (what the UI promises);
 * without it the cost-lean cascade applies: TikTok first, Instagram when few hits. */
spy.get('/profiles', async (c) => {
  const s = await readSession(c.req.raw, c.env);
  if (!s) return jsonError('UNAUTHORIZED', 401);
  await logEvent(c.env, s.sub, 'spy.profiles', `${c.req.query('platform') ?? ''}:${c.req.query('q') ?? ''}`);
  const q = (c.req.query('q') ?? '').trim();
  if (!q) return jsonError('MISSING_QUERY', 400);

  const wanted = (c.req.query('platform') ?? '') as Platform;
  const single = ['tiktok', 'instagram', 'youtube', 'meta'].includes(wanted);

  const used = await dailyUsage(c.env, s.sub, 'scoop');
  const cap = parseInt(c.env.DAILY_SCOOPS ?? '10', 10);
  if (used >= cap) return jsonError('SCOOP_LIMIT', 429);
  if (!(await hasApifyKeys(c.env))) return jsonError('NO_APIFY_KEYS', 501);

  const deep = c.req.query('deep') === '1';
  const out: { platform: Platform; handle: string; url: string }[] = [];
  const profileUrl = (platform: Platform, handle: string): string => {
    if (platform === 'instagram') return `https://www.instagram.com/${handle}/`;
    if (platform === 'tiktok') return `https://www.tiktok.com/@${handle}`;
    if (platform === 'youtube') return `https://www.youtube.com/@${encodeURIComponent(handle.replace(/\s+/g, ''))}`;
    if (platform === 'meta') return `https://www.facebook.com/${encodeURIComponent(handle.replace(/\s+/g, ''))}`;
    return '';
  };
  const collect = (platform: Platform, items: RawItem[]) => {
    const seen = new Set(out.map((o) => `${o.platform}:${o.handle}`));
    for (const it of items.slice(0, 25)) {
      const handle = extractHandle(it);
      if (!handle || seen.has(`${platform}:${handle}`)) continue;
      seen.add(`${platform}:${handle}`);
      out.push({ platform, handle, url: profileUrl(platform, handle) });
      if (out.length >= 20) return;
    }
  };

  const runOne = async (platform: Platform) => {
    const actor = actorForPlatform(c.env, platform);
    const run = await cachedRun<RawItem[]>(
      c.env,
      actor,
      buildInput(c.env, platform, q, 'accounts'),
      24 * 3600,
      platform === 'meta' ? { timeoutSec: 300 } : undefined,
    );
    if (run.ok && run.items) collect(platform, Array.isArray(run.items) ? run.items : (run.items as { data?: RawItem[] }).data ?? []);
    return run;
  };

  if (single) {
    const run = await runOne(wanted);
    if (!run.ok) {
      return jsonError(
        run.error === 'ALL_KEYS_EXHAUSTED' ? 'APIFY_POOL_FAILED' : (run.error ?? 'APIFY_FAILED'),
        run.error === 'ALL_KEYS_EXHAUSTED' ? 503 : 502,
      );
    }
  } else {
    // cascade: TikTok first (cheap discovery), Instagram only when thin/deep —
    // each extra platform run bills the Apify pool, so we cascade reluctantly
    await runOne('tiktok');
    if ((deep || out.length < 3) && out.length < 20) await runOne('instagram');
  }
  return c.json({ hits: out, platform: single ? wanted : 'auto' });
});