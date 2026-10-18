// /api/spy/* — competitor lookup per platform via Apify (all platforms, one pipeline)
import { Hono } from 'hono';
import { Env, Platform } from '../env';
import { cachedRun, actorForPlatform, apifyCacheTtlSec, hasApifyKeys } from '../apify';
import { dailyUsage, incrUsage } from '../db';
import { logEvent } from '../audit';
import { jsonError, readSession } from '../auth';
import { allowedMediaUrl } from '../media';

export const spy = new Hono<{ Bindings: Env }>();

export interface MediaItem {
  id: string;
  source: Platform;
  type: 'video' | 'image';
  contentType: string;
  thumbnail: string;
  /** direct media file (when the scraper exposes it) — used for transcription */
  videoUrl?: string;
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
  /** every downloadable creative in the post/ad (carousel cards, extra videos) */
  media?: { type: 'video' | 'image'; url: string; poster?: string }[];
  /** advertiser / creator avatar */
  avatar?: string;
  /** landing page + CTA (Meta ads) */
  link?: string;
  cta?: string;
  /** Meta: days the ad has been running (longevity = the winner signal) */
  runningDays?: number;
  active?: boolean;
  platforms?: string[];
  /** organic post (not a paid ad) */
  organic?: boolean;
}

/** Ad Library country codes the UI offers ('ALL' = worldwide). */
export function safeCountry(raw: string | undefined): string {
  const c = (raw ?? '').trim().toUpperCase();
  return /^[A-Z]{2}$/.test(c) ? c : 'ALL';
}

/** Ad Library URL for one advertiser page — exactly what the Meta UI opens after you pick a suggestion. */
export function metaPageUrl(pageId: string, country: string): string {
  return `https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=${country}&is_targeted_country=false&media_type=all&search_type=page&view_all_page_id=${encodeURIComponent(pageId)}`;
}

/** Actor input templates; originals can be overridden with APIFY_INPUT_<PLATFORM> JSON containing {QUERY}.
 * All shapes verified against each actor's live Input schema on apify.com (2026-10):
 *  - clockworks/tiktok-scraper: searchQueries / profiles + profileScrapeSections + resultsPerPage
 *  - apify/instagram-scraper: directUrls (URLs win over search) / search+searchType, resultsType posts
 *  - api-ninja/youtube-search-scraper: query + maxResults + type video
 *  - apify/facebook-ads-scraper: startUrls = Ad Library keyword search URL + resultsLimit
 * Pull sizes are deliberately SMALL (12-15): Ad Library and PPR actors bill per
 * item, and the free-credit pool is the scarcest resource in the product. */
export function buildInput(
  env: Env,
  platform: string,
  query: string,
  intent: 'ads' | 'accounts' = 'ads',
  opts?: { pageId?: string; country?: string },
): Record<string, unknown> {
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
      // profiles only when the query is an explicit @handle; otherwise VIDEO search for ads
      // (/user for account discovery). Small pulls: each result is billed.
      return isHandle
        ? { profiles: [q], profileScrapeSections: ['videos'], profileSorting: 'latest', resultsPerPage: 10, excludePinnedPosts: false }
        : intent === 'accounts'
          ? { searchQueries: [raw], searchSection: '/user', resultsPerPage: 5, maxProfilesPerQuery: 5 }
          : { searchQueries: [raw], searchSection: '/video', resultsPerPage: 10, maxProfilesPerQuery: 1 };
    case 'instagram': {
      // EVERY branch carries an explicit resultsLimit: the actor defaults to 200 results per
      // URL/search, so one hashtag/user search could return ~1,850 posts (≈ the whole $5 free
      // credit of a key in a single run — this actually happened).
      if (raw.startsWith('#')) return { directUrls: [`https://www.instagram.com/explore/tags/${q}/`], resultsType: 'posts', resultsLimit: 10, addParentData: false };
      // account discovery = profile details only, never their posts
      if (intent === 'accounts') return { search: q, searchType: 'user', searchLimit: 6, resultsType: 'details', resultsLimit: 1 };
      if (isHandle) return { directUrls: [`https://www.instagram.com/${q}/`], resultsType: 'posts', resultsLimit: 10, addParentData: false };
      if (!raw.includes(' ')) return { directUrls: [`https://www.instagram.com/${q}/`], resultsType: 'posts', resultsLimit: 10, addParentData: false };
      return { search: q, searchType: 'hashtag', searchLimit: 1, resultsType: 'posts', resultsLimit: 10, addParentData: false };
    }
    case 'youtube':
      return { query: raw, maxResults: 10, type: 'video', sortBy: 'popularity' };
    case 'meta': {
      const country = safeCountry(opts?.country);
      // Advertiser picked (the Meta Ad Library flow: search → choose the page → its ads):
      // pull THAT page's ads only — no keyword noise from other advertisers.
      if (opts?.pageId && /^\d{3,25}$/.test(opts.pageId)) {
        return { startUrls: [{ url: metaPageUrl(opts.pageId, country) }], resultsLimit: 16 };
      }
      // VERIFIED live (2026-10): startUrls must be {url} objects, and the Ad Library needs the
      // EXACT-PHRASE search ("Brand Name" quoted) — keyword_unified returns `no_items`.
      return {
        startUrls: [
          {
            url: `https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=${country}&media_type=all&search_type=keyword_exact_phrase&q=${encodeURIComponent(`"${raw}"`)}`,
          },
        ],
        resultsLimit: 10,
      };
    }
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
  videoMeta?: { coverUrl?: string; originalCoverUrl?: string; downloadAddr?: string };
  videoUrl?: string;
  mediaUrls?: string[];
  ownerUsername?: string;
  username?: string;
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
    images?: { original_image_url?: string; resized_image_url?: string; originalImageUrl?: string; resizedImageUrl?: string; url?: string }[];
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
    const img = snap.images?.find((i) => i.original_image_url ?? i.resized_image_url ?? i.originalImageUrl ?? i.resizedImageUrl ?? i.url);
    if (img) return img.original_image_url ?? img.resized_image_url ?? img.originalImageUrl ?? img.resizedImageUrl ?? img.url ?? '';
    const vid = snap.videos?.[0];
    if (vid?.videoPreviewImageUrl) return vid.videoPreviewImageUrl;
    // card/carousel creatives: images and video previews live on the cards
    const card = snap.cards?.find((cd) => cd.originalImageUrl || cd.resizedImageUrl || cd.videoPreviewImageUrl);
    if (card) return card.originalImageUrl || card.resizedImageUrl || card.videoPreviewImageUrl || '';
  }
  const nested = (it.authorMeta as unknown as { ytThumbnail?: string }) ?? {};
  return nested.ytThumbnail ?? '';
}

function videoOf(it: RawItem): string {
  const v = it.snapshot?.videos?.[0];
  const cands = [v?.videoSdUrl, v?.videoHdUrl, it.videoUrl, it.videoHdUrl, it.videoMeta?.downloadAddr, it.mediaUrls?.[0]];
  return cands.find((u) => typeof u === 'string' && /^https:\/\//.test(u) && !/\.(jpe?g|png|webp)(\?|$)/i.test(u)) ?? '';
}

const isTemplate = (s: string | undefined | null): boolean => !!s && /\{\{[^}]+\}\}/.test(s);

function extractHookText(it: RawItem): string {
  const body = it.snapshot?.body?.text ?? it.ad_snapshot_body?.body?.text;
  if (body && !isTemplate(body)) return body;
  // carousel / dynamic-creative (DCO) ads keep their real copy on the cards when
  // snapshot.body is empty or a {{product.brand}} template
  const card = it.snapshot?.cards?.find((cd) => cd.body && !isTemplate(cd.body))?.body;
  if (card) return card;
  const t = it.text ?? it.caption ?? it.title ?? it.description ?? it.fullText ?? '';
  return isTemplate(t) ? '' : t;
}

/** Every creative file in the ad/post — carousel cards, extra videos/images — for viewing + download. */
function mediaOf(it: RawItem): NonNullable<MediaItem['media']> {
  const out: NonNullable<MediaItem['media']> = [];
  const seen = new Set<string>();
  const add = (type: 'video' | 'image', url: string | null | undefined, poster?: string | null) => {
    if (!url || typeof url !== 'string' || !/^https:\/\//.test(url) || seen.has(url)) return;
    seen.add(url);
    out.push({ type, url, ...(poster ? { poster } : {}) });
  };
  const snap = it.snapshot;
  for (const v of snap?.videos ?? []) add('video', v.videoHdUrl || v.videoSdUrl, v.videoPreviewImageUrl);
  for (const cd of (snap?.cards ?? []) as (NonNullable<NonNullable<RawItem['snapshot']>['cards']>[number] & { videoHdUrl?: string; videoSdUrl?: string })[]) {
    if (cd.videoHdUrl || cd.videoSdUrl) add('video', cd.videoHdUrl || cd.videoSdUrl, cd.videoPreviewImageUrl);
    else add('image', cd.originalImageUrl || cd.resizedImageUrl);
  }
  for (const im of snap?.images ?? []) add('image', im.original_image_url ?? im.originalImageUrl ?? im.resized_image_url ?? im.resizedImageUrl ?? im.url);
  // organic platforms (TikTok / IG / YT)
  const r = it as RawItem & { images?: string[]; childPosts?: { displayUrl?: string; videoUrl?: string; type?: string }[] };
  for (const cp of r.childPosts ?? []) cp.videoUrl ? add('video', cp.videoUrl, cp.displayUrl) : add('image', cp.displayUrl);
  if (!snap) {
    const v = videoOf(it);
    if (v) add('video', v, thumbOf(it));
    else if (Array.isArray(r.images)) r.images.forEach((u) => add('image', u));
    else if (it.displayUrl) add('image', it.displayUrl);
  }
  return out.slice(0, 12);
}

function metaExtras(it: RawItem): Pick<MediaItem, 'avatar' | 'link' | 'cta' | 'runningDays' | 'active' | 'platforms'> {
  const r = it as RawItem & {
    startDate?: number;
    endDate?: number;
    isActive?: boolean;
    publisherPlatform?: string[];
    snapshot?: { pageProfilePictureUrl?: string; linkUrl?: string; ctaText?: string; cards?: { linkUrl?: string; ctaText?: string }[] };
  };
  const snap = r.snapshot;
  const started = Date.parse(it.startDateFormatted ?? '') || (typeof r.startDate === 'number' ? r.startDate * 1000 : NaN);
  const ended = typeof r.endDate === 'number' ? r.endDate * 1000 : Date.now();
  return {
    avatar: snap?.pageProfilePictureUrl || undefined,
    link: (snap?.linkUrl && !isTemplate(snap.linkUrl) ? snap.linkUrl : snap?.cards?.[0]?.linkUrl) || undefined,
    cta: snap?.ctaText || snap?.cards?.[0]?.ctaText || undefined,
    runningDays: Number.isFinite(started) ? Math.max(1, Math.round((Math.min(ended, Date.now()) - started) / 86400000)) : undefined,
    active: typeof r.isActive === 'boolean' ? r.isActive : undefined,
    platforms: Array.isArray(r.publisherPlatform) ? r.publisherPlatform.map((p) => String(p).toLowerCase()) : undefined,
  };
}

/** Best-effort handle/name extraction for the reverse (people) search. */
function extractHandle(it: RawItem): string {
  const author = it.author;
  const username =
    typeof author === 'string' && author.trim() ? author : typeof author === 'object' && author !== null ? (author.username ?? author.handle ?? author.fullName ?? '') : '';
  const viaMeta = it.authorMeta?.uniqueId ?? it.authorMeta?.name ?? '';
  const viaOwner = it.ownerUsername ?? it.username ?? '';
  const viaChannel = it.channelTitle ?? it.channelTitleText ?? '';
  // Meta Ad Library: the page profile URL carries the clean alias ("sephora")
  // while pageName may contain spaces — prefer the alias when present.
  const viaPageUri = it.snapshot?.pageProfileUri?.match(/facebook\.com\/([^/?]+)/)?.[1] ?? '';
  const viaPage = it.pageName ?? '';
  const h = (username || viaMeta || viaOwner || viaChannel || viaPageUri || viaPage).trim();
  return h.replace(/^@+/, '').trim();
}

/** Keyword search returns every ad that merely MENTIONS the word. When the query is a
 * brand name, keep the advertisers whose name matches it (exact/contains) so results are
 * about that brand — if nothing matches, the query is a topic and everything is kept. */
export function focusOnBrand<T extends { author: string }>(query: string, items: T[]): T[] {
  const norm = (x: string) => x.toLowerCase().replace(/^@/, '').replace(/[^\p{L}\p{N}]+/gu, '');
  const q = norm(query);
  if (q.length < 3) return items;
  const own = items.filter((it) => {
    const a = norm(it.author);
    return a.length > 0 && (a === q || a.includes(q) || (a.length >= 4 && q.includes(a)));
  });
  return own.length ? own : items;
}

/** Normalizes any platform dump into MediaItem[]. Tolerant by design. */
export function normalizeItems(platform: Platform, items: RawItem[]): MediaItem[] {
  const out: MediaItem[] = [];
  for (const it of items) {
    const id = String(
      it.id ?? it.shortCode ?? it.videoId ?? it.adArchiveId ?? it.adArchiveID ?? crypto.randomUUID().slice(0, 12),
    );
    if ((it as { error?: string }).error) continue; // actor error rows (no_items…)
    const caption = extractHookText(it); // template-free ({{product.brand}} falls back to card copy)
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
    const media = mediaOf(it);
    const isVideo =
      platform === 'meta'
        ? String(rawType).toLowerCase().includes('video') || media[0]?.type === 'video'
        : platform === 'instagram'
          ? /video|reel|clip/i.test(String(rawType)) || !!videoOf(it)
          : true;
    out.push({
      id: `${platform}:${id}`,
      source: platform,
      type: (isVideo ? 'video' : 'image') as MediaItem['type'],
      contentType: 'sales',
      media,
      organic: platform !== 'meta',
      ...(platform === 'meta' ? metaExtras(it) : {}),
      thumbnail: thumb,
      videoUrl: videoOf(it) || undefined,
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

  // Meta advertiser-first flow: the user picked a page from /advertisers → that page's ads only
  const pageId = platform === 'meta' && /^\d{3,25}$/.test(c.req.query('pageId') ?? '') ? (c.req.query('pageId') as string) : '';
  const country = safeCountry(c.req.query('country'));
  const cacheKey = `spy:lookup:v2:${platform}:${country}:${pageId || q.toLowerCase()}`;
  const hit = await c.env.CACHE.get(cacheKey);
  if (hit) {
    // cached results are free for us — don't burn the user's daily quota on them
    return c.json({ items: JSON.parse(hit) as MediaItem[], cached: true, remainingToday: Math.max(0, cap - used) });
  }

  // Works with admin-managed (KV) keys OR the env secret pool.
  if (!(await hasApifyKeys(c.env))) return jsonError('NO_APIFY_KEYS', 501);

  const actorId = actorForPlatform(c.env, platform);
  // Meta Ad Library runs surface results only at the end — give them the max
  // run-sync window (Apify caps `timeout` at 300s); fast scrapers stay at 240s.
  const run = await cachedRun<RawItem[]>(
    c.env,
    actorId,
    buildInput(c.env, platform, q, 'ads', { pageId, country }),
    apifyCacheTtlSec(c.env, 12),
    platform === 'meta' ? { timeoutSec: 300 } : undefined,
  );
  if (!run.ok || !run.items) {
    // keys configured but every run failed ≠ "not configured" — tell the truth
    if (run.error === 'ALL_KEYS_EXHAUSTED') return jsonError('APIFY_POOL_FAILED', 503);
    if (run.error === 'APIFY_BAD_JSON') return jsonError('APIFY_BAD_JSON', 502);
    return jsonError(run.error ?? 'APIFY_FAILED', 502);
  }

  await incrUsage(c.env, s.sub, 'scoop');
  const normalized = normalizeItems(platform, Array.isArray(run.items) ? run.items : (run.items as unknown as { data?: RawItem[] }).data ?? []);
  // a picked page is already exact — brand-focusing only applies to free-text keyword search
  const items = (platform === 'meta' && !pageId ? focusOnBrand(q, normalized) : normalized)
    .sort((a, b) =>
      // Ad Library exposes no view counts — longevity (oldest still-active ad first) is the winner signal
      platform === 'meta' ? Date.parse(a.publishedAt) - Date.parse(b.publishedAt) : b.metrics.views - a.metrics.views,
    )
    .slice(0, 30);
  await c.env.CACHE.put(cacheKey, JSON.stringify(items), { expirationTtl: apifyCacheTtlSec(c.env, 12) });
  // Real scraped creatives feed the shared Ads library straight away (auto-approved — no manual queue)
  c.executionCtx.waitUntil(storeListings(c.env, items, '', s.sub).catch(() => undefined));
  return c.json({ items, cached: false, remainingToday: Math.max(0, cap - used - 1) });
});

/** The playable part of a creative that the listings columns do not cover. */
export function listingExtra(it: MediaItem): string {
  const { videoUrl, media, avatar, link, cta, runningDays, active, platforms, organic } = it;
  return JSON.stringify({ videoUrl, media: media?.slice(0, 12), avatar, link, cta, runningDays, active, platforms, organic });
}

/** Upserts scraped creatives into the Ads library as 'approved' (auto-approval).
 * A re-scrape refreshes the media (platform CDN links are signed and expire). */
export async function storeListings(env: Env, items: MediaItem[], niche: string, by: string | null): Promise<void> {
  if (!items.length) return;
  const stmt = env.DB.prepare(
    `INSERT INTO listings (id, source, type, content_type, thumbnail, title, author, caption, hook, niche, url, metrics, published_at, status, created_by, extra, created_at)
     VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,'approved',?14,?15,datetime('now'))
     ON CONFLICT(id) DO UPDATE SET thumbnail = excluded.thumbnail, type = excluded.type, metrics = excluded.metrics, extra = excluded.extra`,
  );
  await env.DB.batch(
    items.map((it) =>
      stmt.bind(it.id, it.source, it.type, it.contentType, it.thumbnail, it.title, it.author, it.caption, it.hook, niche || it.niche, it.url, JSON.stringify(it.metrics), it.publishedAt, by, listingExtra(it)),
    ),
  );
}

// ---------------------------------------------------------------- advertiser resolver
//
// Step 1 of the Meta Ad Library flow: type a brand → pick the exact advertiser page
// (the suggestion list under the Ad Library search box). Resolved through Meta's own
// typeahead via a tiny resolver actor: adside/meta-ad-library-page-resolver (FREE
// pricing, platform compute only) with scrapeify/facebook-page-id-finder ($0.008/row)
// as the fallback. Both return the same row contract (adlibrary_url = page id).

export interface Advertiser {
  pageId: string;
  name: string;
  avatar: string;
  category: string;
  likes: number;
  verified: boolean;
  alias: string;
  igUsername: string;
  igFollowers: number;
  profileUrl: string;
}

interface ResolverRow {
  adlibrary_url?: string | number;
  page_id?: string | number;
  brand_name?: string;
  name?: string;
  page_name?: string;
  category?: string;
  avatar_url?: string;
  image_uri?: string;
  likes?: number | string;
  verification?: string | boolean;
  page_alias?: string;
  ig_username?: string;
  ig_followers?: number | string;
  profile_url?: string;
}

function toAdvertisers(rows: ResolverRow[]): Advertiser[] {
  const out: Advertiser[] = [];
  const seen = new Set<string>();
  for (const r of rows) {
    const pageId = String(r.adlibrary_url ?? r.page_id ?? '').match(/\d{3,25}/)?.[0] ?? '';
    if (!pageId || seen.has(pageId)) continue;
    seen.add(pageId);
    const alias = String(r.page_alias ?? '').trim();
    out.push({
      pageId,
      name: String(r.brand_name ?? r.page_name ?? r.name ?? alias ?? pageId).trim(),
      avatar: String(r.avatar_url ?? r.image_uri ?? ''),
      category: String(r.category ?? ''),
      likes: num(r.likes),
      verified: r.verification === true || (typeof r.verification === 'string' && /verified/i.test(r.verification) && !/not/i.test(r.verification)),
      alias,
      igUsername: String(r.ig_username ?? '').replace(/^@/, ''),
      igFollowers: num(r.ig_followers),
      profileUrl: String(r.profile_url ?? (alias ? `https://www.facebook.com/${alias}` : `https://www.facebook.com/${pageId}`)),
    });
  }
  return out;
}

export async function resolveAdvertisers(env: Env, q: string, country: string): Promise<{ ok: boolean; items: Advertiser[]; error?: string }> {
  const cacheKey = `spy:adv:v1:${country}:${q.toLowerCase()}`;
  const hit = await env.CACHE.get(cacheKey);
  if (hit) return { ok: true, items: JSON.parse(hit) as Advertiser[] };
  const primary = (env as unknown as Record<string, string | undefined>).APIFY_ACTOR_META_PAGES ?? 'adside/meta-ad-library-page-resolver';
  let run = await cachedRun<ResolverRow[]>(env, primary, { brand_name: q, country, limit: 8 }, 7 * 86400, { timeoutSec: 90 });
  let items = run.ok && Array.isArray(run.items) ? toAdvertisers(run.items) : [];
  if (!items.length) {
    run = await cachedRun<ResolverRow[]>(env, 'scrapeify/facebook-page-id-finder', { brand_name: q }, 7 * 86400, { timeoutSec: 90 });
    items = run.ok && Array.isArray(run.items) ? toAdvertisers(run.items) : [];
  }
  if (!items.length && !run.ok) return { ok: false, items: [], error: run.error === 'ALL_KEYS_EXHAUSTED' ? 'APIFY_POOL_FAILED' : (run.error ?? 'APIFY_FAILED') };
  items = items.slice(0, 8);
  await env.CACHE.put(cacheKey, JSON.stringify(items), { expirationTtl: 7 * 86400 });
  return { ok: true, items };
}

spy.get('/advertisers', async (c) => {
  const s = await readSession(c.req.raw, c.env);
  if (!s) return jsonError('UNAUTHORIZED', 401);
  const q = (c.req.query('q') ?? '').trim().replace(/^@/, '').slice(0, 80);
  if (q.length < 2) return jsonError('MISSING_QUERY', 400);
  const country = safeCountry(c.req.query('country'));
  await logEvent(c.env, s.sub, 'spy.advertisers', `${country}:${q}`);
  // own cheap bucket: the resolver costs ~nothing, but it must not be an unmetered tap
  const used = await dailyUsage(c.env, s.sub, 'advertisers');
  if (used >= 40) return jsonError('SCOOP_LIMIT', 429);
  if (!(await hasApifyKeys(c.env))) return jsonError('NO_APIFY_KEYS', 501);
  const r = await resolveAdvertisers(c.env, q, country);
  if (!r.ok) return jsonError(r.error ?? 'APIFY_FAILED', r.error === 'APIFY_POOL_FAILED' ? 503 : 502);
  await incrUsage(c.env, s.sub, 'advertisers');
  return c.json({ items: r.items, country });
});

// ---------------------------------------------------------------- media proxy (view + download)
//
// Platform CDNs ignore <a download> cross-origin and some block hotlinking, so the
// viewer streams creatives through here. Host allow-list only (no open proxy).
spy.get('/media', async (c) => {
  const s = await readSession(c.req.raw, c.env);
  if (!s) return jsonError('UNAUTHORIZED', 401);
  const url = allowedMediaUrl(c.req.query('url'));
  if (!url) return jsonError('BAD_URL', 400);
  const upstream = await fetch(url.toString(), {
    headers: { 'User-Agent': 'Mozilla/5.0 AdSpyer', ...(c.req.header('Range') ? { Range: c.req.header('Range') as string } : {}) },
  });
  if (!upstream.ok && upstream.status !== 206) return jsonError('MEDIA_UNAVAILABLE', 502);
  const type = upstream.headers.get('content-type') ?? 'application/octet-stream';
  if (!/^(image|video|audio)\//.test(type) && type !== 'application/octet-stream') return jsonError('BAD_MEDIA', 415);
  const headers = new Headers({ 'Content-Type': type, 'Cache-Control': 'private, max-age=3600', 'X-Content-Type-Options': 'nosniff' });
  for (const h of ['content-length', 'content-range', 'accept-ranges']) {
    const v = upstream.headers.get(h);
    if (v) headers.set(h, v);
  }
  if (c.req.query('dl') === '1') {
    const ext = type.includes('mp4') ? 'mp4' : type.includes('png') ? 'png' : type.includes('webp') ? 'webp' : type.startsWith('video') ? 'mp4' : 'jpg';
    const name = (c.req.query('name') ?? 'adspyer-creative').replace(/[^\w.-]+/g, '-').slice(0, 60) || 'adspyer-creative';
    headers.set('Content-Disposition', `attachment; filename="${name}.${ext}"`);
  }
  return new Response(upstream.body, { status: upstream.status, headers });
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
  const out: { platform: Platform; handle: string; url: string; pageId?: string; avatar?: string }[] = [];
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
    if (platform === 'meta') {
      // Meta accounts = the Ad Library's advertiser suggestions (cheap resolver, not an ad scrape)
      const r = await resolveAdvertisers(c.env, q.replace(/^@/, ''), safeCountry(c.req.query('country')));
      for (const a of r.items) out.push({ platform: 'meta', handle: a.name, url: a.profileUrl, pageId: a.pageId, avatar: a.avatar });
      return { ok: r.ok, items: null, error: r.error === 'APIFY_POOL_FAILED' ? 'ALL_KEYS_EXHAUSTED' : r.error };
    }
    const actor = actorForPlatform(c.env, platform);
    const run = await cachedRun<RawItem[]>(
      c.env,
      actor,
      buildInput(c.env, platform, q, 'accounts'),
      24 * 3600,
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