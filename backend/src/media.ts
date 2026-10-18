// Real creative understanding for the analysis engine:
//  - transcribe(): speech → text with Cloudflare Workers AI Whisper (needs the `AI` binding)
//  - describeVisual(): the ad's frame read by a multimodal NVIDIA NIM model
// Both are best-effort and cached: when a step is impossible the analysis says so
// instead of pretending it watched the ad.
import { Env } from './env';
import { nimGenerate, extractJson } from './nvidia';

// Only fetch from the platforms' own CDNs — the URL comes from the client.
const ALLOWED_HOSTS = [
  'fbcdn.net', 'facebook.com', 'tiktokcdn.com', 'tiktokcdn-us.com', 'tiktok.com', 'tiktokv.com', 'byteoversea.com',
  'cdninstagram.com', 'instagram.com', 'googlevideo.com', 'ytimg.com', 'ggpht.com', 'apify.com',
];

export function allowedMediaUrl(raw: string | undefined): URL | null {
  if (!raw) return null;
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:') return null;
    const h = u.hostname.toLowerCase();
    return ALLOWED_HOSTS.some((d) => h === d || h.endsWith('.' + d)) ? u : null;
  } catch {
    return null;
  }
}

function hash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16) + s.length.toString(16);
}

function toBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

async function fetchCapped(url: URL, maxBytes: number): Promise<{ buf: ArrayBuffer; type: string } | null> {
  const res = await fetch(url.toString(), { headers: { 'User-Agent': 'Mozilla/5.0 AdSpyer' } });
  if (!res.ok || !res.body) return null;
  const declared = parseInt(res.headers.get('content-length') ?? '0', 10);
  if (declared > maxBytes) return null;
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) {
    out.set(c, off);
    off += c.byteLength;
  }
  return { buf: out.buffer, type: res.headers.get('content-type') ?? '' };
}

export interface Transcript {
  text: string;
}

/** Speech-to-text for a video ad. Returns null when impossible (no binding, no audio, too big…). */
export async function transcribe(env: Env, videoUrl: string | undefined): Promise<Transcript | null> {
  const url = allowedMediaUrl(videoUrl);
  if (!url || !env.AI) return null;
  const key = `media:tr:${hash(url.pathname + url.search)}`;
  const hit = await env.CACHE.get(key);
  if (hit !== null) return hit ? { text: hit } : null;
  try {
    const file = await fetchCapped(url, 14 * 1024 * 1024);
    if (!file) return null;
    const out = (await env.AI.run('@cf/openai/whisper-large-v3-turbo', { audio: toBase64(file.buf) })) as { text?: string };
    const text = (out?.text ?? '').trim();
    await env.CACHE.put(key, text, { expirationTtl: 14 * 86400 });
    return text ? { text: text.slice(0, 6000) } : null;
  } catch {
    return null;
  }
}

/** What the creative actually shows (people, product, on-screen text, style) from its frame. */
export async function describeVisual(env: Env, imageUrl: string | undefined, lang: 'ar' | 'en'): Promise<string | null> {
  const url = allowedMediaUrl(imageUrl);
  if (!url) return null;
  const key = `media:vis:${lang}:${hash(url.pathname + url.search)}`;
  const hit = await env.CACHE.get(key);
  if (hit !== null) return hit || null;
  try {
    const file = await fetchCapped(url, 1_500_000);
    if (!file) return null;
    const mime = file.type.startsWith('image/') ? file.type.split(';')[0] : 'image/jpeg';
    const run = await nimGenerate(
      env,
      [
        {
          role: 'user',
          content: [
            {
              type: 'text',
              text: `You are looking at one frame of a paid social ad. Describe ONLY what is visible, in ${lang === 'ar' ? 'Arabic' : 'English'}, max 90 words: who/what is shown, the product or app UI, any on-screen text (quote it exactly), colors/style, and the ad format. Do not guess beyond the image.`,
            },
            { type: 'image_url', image_url: { url: `data:${mime};base64,${toBase64(file.buf)}` } },
          ],
        },
      ],
      { maxTokens: 400, temperature: 0.2, timeoutMs: 40_000 },
    );
    const text = (run.text ?? '').trim().slice(0, 700);
    await env.CACHE.put(key, text, { expirationTtl: text ? 14 * 86400 : 1800 });
    return text || null;
  } catch {
    return null;
  }
}

export interface AdBreakdown {
  why: string;
  beats: string[];
  genPrompt: string;
}

/** Why a creative wins, a beat sheet to remake it, and a ready prompt for AI video/image generators. */
export async function breakdownAd(
  env: Env,
  a: { platform: string; organic: boolean; type: string; author: string; hook: string; caption: string; visual?: string; transcript?: string; runningDays?: number; views?: number; likes?: number },
  brand: string,
  lang: 'ar' | 'en',
): Promise<AdBreakdown | null> {
  const run = await nimGenerate(
    env,
    [
      {
        role: 'system',
        content: `You are a senior creative strategist. Break down ONE ad/post using ONLY the evidence given. Reply with ONLY JSON:
{"why":"2-3 sentences: why it works (angle, awareness stage, hook pattern, proof, CTA)${a.runningDays ? ' and what its longevity implies' : ''} — say 'likely' when inferring","beats":["beat 1 with timing, e.g. 0-3s: ...","..."],"genPrompt":"ONE self-contained English prompt for an AI video generator (Veo/Sora/Runway/Kling) that remakes this concept for the user's brand: subject, setting, camera, lighting, on-screen text, voiceover line, pacing, aspect ratio 9:16"}
5-7 beats that mirror the original's structure but adapted to the user's brand. ${lang === 'ar' ? '"why" and "beats" in Egyptian Arabic; "genPrompt" in English.' : 'All in English.'} Never invent metrics or quotes.`,
      },
      {
        role: 'user',
        content: `USER BRAND: ${brand || 'unknown'}
CREATIVE: ${a.organic ? 'organic' : 'paid'} ${a.type} on ${a.platform} by ${a.author || '?'}${a.runningDays ? ` · running ${a.runningDays} days` : ''}${a.views ? ` · ${a.views} views` : ''}${a.likes ? ` · ${a.likes} likes` : ''}
COPY: ${(a.hook || a.caption).slice(0, 500)}
FRAME: ${a.visual ?? 'not read'}
SPEECH: ${a.transcript ?? (a.type === 'video' ? 'not transcribed' : 'static image')}`,
      },
    ],
    { maxTokens: 1100, temperature: 0.4, timeoutMs: 45_000 },
  );
  const j = run.text ? extractJson<Partial<AdBreakdown>>(run.text) : null;
  if (!j?.why || !Array.isArray(j.beats)) return null;
  return {
    why: String(j.why).slice(0, 700),
    beats: j.beats.slice(0, 8).map((b) => String(b).slice(0, 240)),
    genPrompt: String(j.genPrompt ?? '').slice(0, 1200),
  };
}

/** Reads up to 3 distinct frames/images of one creative (carousel cards, previews) with vision. */
export async function describeFrames(env: Env, urls: string[], lang: 'ar' | 'en'): Promise<string | null> {
  const uniq = [...new Set(urls.filter(Boolean))].filter((u) => allowedMediaUrl(u)).slice(0, 3);
  if (!uniq.length) return null;
  const out = await Promise.all(uniq.map((u) => describeVisual(env, u, lang)));
  const parts = out.map((d, i) => (d ? (uniq.length > 1 ? `[${i + 1}] ${d}` : d) : '')).filter(Boolean);
  return parts.length ? parts.join('\n') : null;
}
