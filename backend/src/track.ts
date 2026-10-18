// Central activity tracking: server-side request log + client beacon ingestion.
// Everything is written to the D1 `events` table via waitUntil so it never slows a request.
import { Env } from './env';

export interface TrackRow {
  kind: 'hit' | 'pageview' | 'api' | 'event' | 'error' | 'auth' | 'admin';
  name?: string;
  path?: string;
  method?: string;
  status?: number | null;
  ms?: number | null;
  user_id?: string | null;
  email?: string | null;
  visitor_id?: string | null;
  session_id?: string | null;
  referrer?: string | null;
  lang?: string | null;
  detail?: unknown;
  output?: string | null;
}

export interface Client {
  ip: string;
  country: string;
  city: string;
  region: string;
  device: string;
  browser: string;
  os: string;
  ua: string;
}

const BOT_RE = /bot|crawl|spider|slurp|facebookexternalhit|preview|headless|lighthouse|monitor|curl|wget|python-requests|axios|go-http|node-fetch|uptime/i;

export function parseUA(ua: string): Pick<Client, 'device' | 'browser' | 'os'> {
  const device = BOT_RE.test(ua)
    ? 'bot'
    : /ipad|tablet|playbook|silk/i.test(ua) || (/android/i.test(ua) && !/mobile/i.test(ua))
      ? 'tablet'
      : /mobi|iphone|ipod|android/i.test(ua)
        ? 'mobile'
        : 'desktop';
  const browser = /edg\//i.test(ua)
    ? 'Edge'
    : /opr\/|opera/i.test(ua)
      ? 'Opera'
      : /samsungbrowser/i.test(ua)
        ? 'Samsung'
        : /firefox|fxios/i.test(ua)
          ? 'Firefox'
          : /chrome|crios/i.test(ua)
            ? 'Chrome'
            : /safari/i.test(ua)
              ? 'Safari'
              : ua
                ? 'Other'
                : '';
  const os = /windows/i.test(ua)
    ? 'Windows'
    : /iphone|ipad|ipod/i.test(ua)
      ? 'iOS'
      : /android/i.test(ua)
        ? 'Android'
        : /mac os/i.test(ua)
          ? 'macOS'
          : /linux/i.test(ua)
            ? 'Linux'
            : ua
              ? 'Other'
              : '';
  return { device, browser, os };
}

export function clientInfo(req: Request): Client {
  const ua = req.headers.get('User-Agent') ?? '';
  const cf = ((req as any).cf ?? {}) as Record<string, unknown>;
  return {
    ip: req.headers.get('CF-Connecting-IP') ?? '',
    country: String(cf.country ?? req.headers.get('CF-IPCountry') ?? ''),
    city: String(cf.city ?? ''),
    region: String(cf.region ?? ''),
    ua: ua.slice(0, 300),
    ...parseUA(ua),
  };
}

const SENSITIVE = /pass|token|secret|authorization|cookie|key|credential|otp|card/i;

/** Redact secrets + shorten long strings (attachments/base64) so detail stays small and safe. */
export function sanitize(v: unknown, depth = 0): unknown {
  if (v == null) return v;
  if (typeof v === 'string') return v.length > 240 ? `${v.slice(0, 240)}… (${v.length} chars)` : v;
  if (typeof v !== 'object') return v;
  if (depth > 3) return '…';
  if (Array.isArray(v)) {
    const out: unknown[] = v.slice(0, 8).map((x) => sanitize(x, depth + 1));
    if (v.length > 8) out.push(`… +${v.length - 8} more`);
    return out;
  }
  const out: Record<string, unknown> = {};
  for (const [k, val] of Object.entries(v as Record<string, unknown>).slice(0, 25)) {
    out[k] = SENSITIVE.test(k) ? '[redacted]' : sanitize(val, depth + 1);
  }
  return out;
}

function detailText(d: unknown): string | null {
  if (d == null) return null;
  const s = typeof d === 'string' ? d.slice(0, 4000) : JSON.stringify(sanitize(d));
  return s.length > 4000 ? `${s.slice(0, 4000)}…` : s;
}

export async function writeEvent(env: Env, client: Client | null, r: TrackRow): Promise<void> {
  try {
    const c = client;
    await env.DB.prepare(
      `INSERT INTO events (kind, name, path, method, status, ms, user_id, email, visitor_id, session_id, ip, country, city, region, device, browser, os, ua, referrer, lang, detail, output)
       VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15,?16,?17,?18,?19,?20,?21,?22)`,
    )
      .bind(
        r.kind,
        (r.name ?? '').slice(0, 80),
        (r.path ?? '').slice(0, 300),
        r.method ?? '',
        r.status ?? null,
        r.ms ?? null,
        r.user_id ?? null,
        r.email ?? null,
        (r.visitor_id ?? '').slice(0, 64) || null,
        (r.session_id ?? '').slice(0, 64) || null,
        c?.ip ?? null,
        c?.country ?? null,
        c?.city ?? null,
        c?.region ?? null,
        c?.device ?? null,
        c?.browser ?? null,
        c?.os ?? null,
        c?.ua ?? null,
        (r.referrer ?? '').slice(0, 300) || null,
        r.lang ?? null,
        detailText(r.detail),
        r.output ?? null,
      )
      .run();
  } catch {
    /* tracking must never break the request path */
  }
}

/** Map an API path to a human-meaningful event name. */
export function eventName(method: string, path: string): string {
  const p = path.replace(/^\/api\//, '').replace(/\/[0-9]+(?=\/|$)/g, '/:id');
  const map: Record<string, string> = {
    'POST auth/register': 'signup',
    'POST auth/login': 'login',
    'POST auth/logout': 'logout',
    'GET auth/google': 'google.start',
    'GET auth/google/callback': 'google.callback',
    'GET spy/lookup': 'search.ads',
    'GET spy/profiles': 'search.people',
    'POST analysis/script': 'analysis.script',
    'POST analysis/remix': 'analysis.remix',
    'POST agent/run': 'agent.run',
    'GET agent/memory': 'agent.memory.view',
    'DELETE agent/memory': 'agent.memory.clear',
    'POST brandkit/generate': 'brandkit.generate',
    'POST account/saved': 'hook.save',
    'DELETE account/saved/:id': 'hook.unsave',
    'PUT account/brand': 'brand.update',
    'POST account/onboarding': 'onboarding',
    'GET ads/feed': 'feed.view',
    'POST ads/harvest': 'ads.harvest',
    'POST admin/login': 'admin.login',
  };
  return map[`${method} ${p}`] ?? `${method.toLowerCase()}:${p}`;
}

/** Endpoints whose request body is worth logging. Auth endpoints are never body-logged (passwords). */
export const LOG_BODY = new Set(['agent/run', 'analysis/script', 'analysis/remix', 'brandkit/generate', 'ads/harvest', 'account/saved', 'account/onboarding']);

export function referrerHost(ref: string | null | undefined): string {
  if (!ref) return '';
  try {
    return new URL(ref).host;
  } catch {
    return ref.slice(0, 80);
  }
}

// ---------------- outputs: what the user actually got back ----------------

/** Calls whose response is worth keeping so the admin can see inputs AND results. */
export const LOG_OUTPUT = new Set(['search.ads', 'search.people', 'analysis.script', 'analysis.remix', 'agent.run', 'brandkit.generate']);
/** Pure-noise calls: not stored at all (keeps D1 writes low). */
export const SKIP_NAMES = new Set(['get:auth/me', 'get:ads/filters', 'get:account/onboarding', 'get:account/brand', 'get:account/saved', 'get:agent/memory']);

const OUTPUT_CAP = 60_000;

function slimAd(a: any) {
  return {
    id: a.id, source: a.source, title: a.title, author: a.author, hook: a.hook,
    caption: typeof a.caption === 'string' ? a.caption.slice(0, 300) : a.caption,
    url: a.url, thumbnail: a.thumbnail, metrics: a.metrics, publishedAt: a.publishedAt,
  };
}

/** Turn a response body into a compact JSON string for the admin results viewer. */
export function buildOutput(name: string, contentType: string, text: string): string | null {
  try {
    let out: any;
    if (contentType.includes('ndjson')) {
      const steps: string[] = [];
      let ads: any[] = [];
      let done: any = null;
      let error: any = null;
      for (const line of text.split(String.fromCharCode(10))) {
        if (!line.trim()) continue;
        const m = JSON.parse(line);
        if (m.t === 'step' && m.text) steps.push(`${m.state ?? ''} ${m.text}`.trim());
        else if (m.t === 'ads' && Array.isArray(m.ads)) ads = m.ads;
        else if (m.t === 'done') done = m;
        else if (m.t === 'error') error = m;
      }
      out = { steps: steps.slice(-40), ads: ads.slice(0, 40).map(slimAd), ...(done ? { done } : {}), ...(error ? { error } : {}) };
    } else {
      out = JSON.parse(text);
      if (Array.isArray(out?.items)) out = { ...out, items: out.items.slice(0, 40).map(slimAd) };
      if (Array.isArray(out?.ads)) out = { ...out, ads: out.ads.slice(0, 40).map(slimAd) };
    }
    let s = JSON.stringify(out);
    if (s.length > OUTPUT_CAP) s = JSON.stringify({ truncated: true, preview: s.slice(0, OUTPUT_CAP - 100) });
    return s;
  } catch {
    return text.slice(0, 4000) || null;
  }
}
