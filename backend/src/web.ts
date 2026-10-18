// Open-web access for the agent: web_search (DuckDuckGo HTML, Apify Google as a capped
// fallback) and read_page (Jina reader → markdown, plain fetch as fallback).
// Everything is KV-cached and size-capped; private/internal addresses are refused.
import { Env } from './env';
import { cachedRun, hasApifyKeys } from './apify';

export interface WebHit {
  title: string;
  url: string;
  snippet: string;
}

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

function hash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16) + s.length.toString(16);
}

/** http(s) only, no localhost / private ranges / raw IPs / internal TLDs (SSRF guard). */
export function safePublicUrl(raw: string): URL | null {
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    const h = u.hostname.toLowerCase();
    if (!h.includes('.') || h === 'localhost') return null;
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(h) || h.includes(':') || h.startsWith('[')) return null;
    if (/\.(local|internal|lan|home|corp|localhost)$/.test(h)) return null;
    return u;
  } catch {
    return null;
  }
}

const decode = (s: string) =>
  s
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

async function ddg(query: string): Promise<WebHit[]> {
  const res = await fetch('https://html.duckduckgo.com/html/', {
    method: 'POST',
    headers: { 'User-Agent': UA, 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'text/html' },
    body: `q=${encodeURIComponent(query)}`,
  });
  if (!res.ok) return [];
  const html = await res.text();
  const hits: WebHit[] = [];
  for (const block of html.split(/<div class="result results_links/).slice(1)) {
    if (hits.length >= 8) break;
    const link = /<a[^>]+class="result__a"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/.exec(block);
    if (!link) continue;
    let url = link[1].replace(/&amp;/g, '&');
    const redirect = /[?&]uddg=([^&]+)/.exec(url);
    if (redirect) url = decodeURIComponent(redirect[1]);
    if (url.startsWith('//')) url = 'https:' + url;
    if (!safePublicUrl(url) || /duckduckgo\.com\/y\.js/.test(url)) continue; // ads
    const snip = /<a[^>]+class="result__snippet"[^>]*>([\s\S]*?)<\/a>/.exec(block);
    hits.push({ title: decode(link[2]).slice(0, 140), url, snippet: decode(snip?.[1] ?? '').slice(0, 280) });
  }
  return hits;
}

interface GoogleRow {
  organicResults?: { title?: string; url?: string; description?: string }[];
}

/** Paid-but-tiny fallback when DuckDuckGo blocks the datacenter IP: Apify Google Search, ≤ $0.02/search. */
async function googleViaApify(env: Env, query: string): Promise<WebHit[]> {
  if (!(await hasApifyKeys(env))) return [];
  const run = await cachedRun<GoogleRow[]>(env, 'apify/google-search-scraper', { queries: query, resultsPerPage: 8, maxPagesPerQuery: 1 }, 6 * 3600, { timeoutSec: 90 });
  if (!run.ok || !Array.isArray(run.items)) return [];
  return (run.items[0]?.organicResults ?? [])
    .filter((r) => r.url && safePublicUrl(r.url))
    .slice(0, 8)
    .map((r) => ({ title: (r.title ?? '').slice(0, 140), url: r.url as string, snippet: (r.description ?? '').slice(0, 280) }));
}

export async function webSearch(env: Env, query: string): Promise<{ hits: WebHit[]; via: string }> {
  const q = query.trim().slice(0, 200);
  const key = `web:s:${hash(q.toLowerCase())}`;
  const hit = await env.CACHE.get(key);
  if (hit) {
    try {
      return { hits: JSON.parse(hit) as WebHit[], via: 'cache' };
    } catch {
      /* refetch */
    }
  }
  let hits: WebHit[] = [];
  let via = 'duckduckgo';
  try {
    hits = await ddg(q);
  } catch {
    hits = [];
  }
  if (!hits.length) {
    via = 'google';
    try {
      hits = await googleViaApify(env, q);
    } catch {
      hits = [];
    }
  }
  if (hits.length) await env.CACHE.put(key, JSON.stringify(hits), { expirationTtl: 6 * 3600 });
  return { hits, via };
}

/** Readable text of a public page (markdown from the Jina reader, plain-text strip as fallback). */
export async function readPage(env: Env, rawUrl: string): Promise<string | null> {
  const u = safePublicUrl(rawUrl);
  if (!u) return null;
  const key = `web:p:${hash(u.toString())}`;
  const hit = await env.CACHE.get(key);
  if (hit) return hit;
  let text = '';
  try {
    const res = await fetch(`https://r.jina.ai/${u.toString()}`, { headers: { Accept: 'text/plain', 'X-Return-Format': 'markdown' } });
    if (res.ok) text = (await res.text()).trim();
  } catch {
    /* fall through to direct fetch */
  }
  if (text.length < 200) {
    try {
      const res = await fetch(u.toString(), { headers: { 'User-Agent': UA, Accept: 'text/html' } });
      if (res.ok) {
        const html = (await res.text()).slice(0, 600_000);
        text = decode(html.replace(/<(script|style|noscript|svg)[\s\S]*?<\/\1>/gi, ' ').replace(/<\/(p|div|li|h[1-6]|br|tr)>/gi, '$&\n'));
      }
    } catch {
      return null;
    }
  }
  if (!text) return null;
  text = text.replace(/\n{3,}/g, '\n\n').slice(0, 9000);
  await env.CACHE.put(key, text, { expirationTtl: 6 * 3600 });
  return text;
}
