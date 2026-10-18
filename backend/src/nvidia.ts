// NVIDIA NIM (build.nvidia.com) inference layer — OpenAI-compatible endpoint.
// Facts verified from official docs (2026-10):
//   Base URL https://integrate.api.nvidia.com/v1, POST /chat/completions,
//   Authorization: Bearer $NVIDIA_API_KEY. Free tier ≈ 40 RPM/model, no credit card.
//
// Free-tier survival strategy (dozens of users without paying):
//   1. KV result cache — every unique (prompt # hash, lang) is stored up to 7 days.
//   2. Daily per-user caps (routes already enforce) — limits total request volume.
//   3. RPM guard — if the shared minute-bucket is near 40 RPM we skip to the next
//      model or fall back to the local heuristic instead of hammering 429s.
//   4. Model chain + key pool — a 429/402/401 trips to the next model, then the
//      next key (NVIDIA_API_KEYS supports several comma-separated keys).
import { Env } from './env';

const BASE = 'https://integrate.api.nvidia.com/v1';

function modelList(env: Env): string[] {
  // env-configurable comma-separated; nemotron-3-super verified live 200 OK (2026-10);
  // the others are fallbacks (lightning failed 404/unavailable on this account that day)
  const list = (env.NIM_MODELS ?? 'nvidia/nemotron-3-super-120b-a12b,nvidia/nemotron-3.5-lightning-30b-a3b,deepseek-ai/deepseek-v4.1-flash')
    .split(',')
    .map((m) => m.trim())
    .filter(Boolean);
  // tolerate IDs written without a publisher prefix for known publishers
  return list.map(fixModelId);
}

function fixModelId(id: string): string {
  if (id.includes('/')) return id;
  if (/^deepseek/i.test(id)) return `deepseek-ai/${id}`;
  if (/^glm/i.test(id)) return `zai/${id}`;
  return `nvidia/${id}`;
}

function keyList(env: Env): string[] {
  return (env.NIM_API_KEYS ?? '')
    .split(',')
    .map((k) => k.trim())
    .filter(Boolean)
    .slice(0, 10);
}

const STATE_KEY = 'nim:pool:state';

interface NimState {
  day: string;
  trippedKeys: number[];   // key indices that returned 401/402 (dead for the day)
  trippedModels: string[]; // models that 429-hammered this hour (or 404: unknown)
  rpmMinute: string;       // YYYYMMDDTHHMM of current window
  rpmCount: number;        // calls made in this minute window (all keys)
  lastAttempt?: { at: string; model: string; status: number | string; ms: number } | null;
}

function dayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function minuteKey(): string {
  return new Date().toISOString().slice(0, 16);
}

async function loadState(env: Env): Promise<NimState> {
  const raw = await env.CACHE.get<NimState>(STATE_KEY, 'json');
  if (raw && raw.day === dayKey() && raw.rpmMinute === minuteKey()) return raw;
  if (raw && raw.day === dayKey()) return { ...raw, rpmMinute: minuteKey(), rpmCount: 0 };
  return { day: dayKey(), trippedKeys: [], trippedModels: [], rpmMinute: minuteKey(), rpmCount: 0 };
}

async function saveState(env: Env, st: NimState): Promise<void> {
  await env.CACHE.put(STATE_KEY, JSON.stringify(st), { expirationTtl: 86400 * 2 });
}

interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  /** string for plain chat; typed parts when images are attached (OpenAI-compatible) */
  content: string | NimContentPart[];
}

export type NimContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } };

/** default multimodal model (verified live on build.nvidia.com, 2026-10):
 * nemotron-3-nano-omni accepts image_url parts on the free integrate endpoint */
function visionModels(env: Env): string[] {
  const extra = (env.NIM_VISION_MODELS ?? '')
    .split(',')
    .map((m) => fixModelId(m.trim()))
    .filter(Boolean);
  return [...new Set(['nvidia/nemotron-3-nano-omni-30b-a3b-reasoning', ...extra])];
}

export interface NimRun {
  text: string | null;
  error?: string;
  modelUsed?: string;
  judgedBy: 'nvidia_ai' | 'none';
}

export async function nimGenerate(
  env: Env,
  messages: ChatMessage[],
  opts?: { maxTokens?: number; temperature?: number; rpmSoftLimit?: number; timeoutMs?: number; budgetMs?: number },
): Promise<NimRun> {
  const run = await nimOnly(env, messages, opts);
  // NIM down / rate-limited / out of budget → Cloudflare Workers AI answers instead of
  // the user getting a fake local heuristic. Text-only (image parts are dropped).
  const out = run.text ? run : ((await workersAiGenerate(env, messages, opts)) ?? run);
  if (out.text) out.text = stripStrayScripts(out.text, messages);
  return out;
}

// CJK, kana, hangul, Cyrillic, Thai, Devanagari, Hebrew, full-width forms
const STRAY = /[\u0400-\u04FF\u0590-\u05FF\u0900-\u097F\u0E00-\u0E7F\u3000-\u30FF\u3400-\u4DBF\u4E00-\u9FFF\uAC00-\uD7AF\uF900-\uFAFF\uFF00-\uFFEF]+/g;

/** Multilingual models (DeepSeek, Qwen-family) leak words from other scripts into
 * Arabic/English replies (Chinese button labels, Cyrillic fragments). Drop any script the prompt
 * itself never contained — quoted ads in that script keep it. */
export function stripStrayScripts(text: string, messages: ChatMessage[]): string {
  const prompt = messages.map((m) => (typeof m.content === 'string' ? m.content : m.content.map((p) => (p.type === 'text' ? p.text : '')).join(' '))).join(' ');
  if (new RegExp(STRAY.source).test(prompt)) return text;
  return text
    .replace(STRAY, '')
    .replace(/\[\s*\]/g, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/ +([\u060C,.:;!?])/g, '$1');
}

const CF_TEXT_MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
const CF_RESERVE_MS = 20_000; // time kept back for the Workers AI fallback

async function workersAiGenerate(
  env: Env,
  messages: ChatMessage[],
  opts?: { maxTokens?: number; temperature?: number },
): Promise<NimRun | null> {
  if (!env.AI) return null;
  const flat = messages.map((m) => ({
    role: m.role,
    content: typeof m.content === 'string' ? m.content : m.content.filter((p) => p.type === 'text').map((p) => (p as { text: string }).text).join('\n'),
  }));
  try {
    const t0 = Date.now();
    const out = (await env.AI.run(CF_TEXT_MODEL, {
      messages: flat,
      max_tokens: Math.min(opts?.maxTokens ?? 1800, 3000),
      temperature: opts?.temperature ?? 0.4,
    })) as { response?: unknown };
    const text = typeof out?.response === 'string' ? out.response : out?.response ? JSON.stringify(out.response) : '';
    console.log(`cf-ai ${text ? 'ok' : 'empty'} ${Date.now() - t0}ms head=${text.slice(0, 160)}`);
    return text.trim() ? { text: text.trim(), judgedBy: 'nvidia_ai', modelUsed: CF_TEXT_MODEL } : null;
  } catch (e) {
    console.log(`cf-ai fail ${(e as Error).message}`.slice(0, 200));
    return null;
  }
}

async function nimOnly(
  env: Env,
  messages: ChatMessage[],
  opts?: { maxTokens?: number; temperature?: number; rpmSoftLimit?: number; timeoutMs?: number; budgetMs?: number },
): Promise<NimRun> {
  const keys = keyList(env);
  if (!keys.length) return { text: null, judgedBy: 'none', error: 'NO_NIM_KEYS' };
  // total wall-clock for the NIM chain; whatever is left past it goes to the fallback
  const until = Date.now() + Math.max(8_000, (opts?.budgetMs ?? 75_000) - (env.AI ? CF_RESERVE_MS : 0));

  // image parts → only multimodal models can serve the request
  const wantsVision = messages.some(
    (m) => Array.isArray(m.content) && m.content.some((p) => p.type === 'image_url'),
  );
  const models = wantsVision ? [...visionModels(env), ...modelList(env)] : modelList(env);
  console.log(`nim:v2 start models=${models.length} keys=${keys.length} vision=${wantsVision}`);
  const st = await loadState(env);
  const rpmLimit = opts?.rpmSoftLimit ?? 38; // stay under the ~40 RPM free cap

  for (const model of models) {
    if (st.trippedModels.includes(model)) continue;
    for (let i = 0; i < keys.length; i++) {
      if (st.trippedKeys.includes(i)) continue;
      const remaining = until - Date.now();
      if (remaining < 5_000) {
        await saveState(env, st);
        return { text: null, judgedBy: 'none', error: 'NIM_BUDGET' };
      }
      if (st.rpmCount >= rpmLimit) {
        await saveState(env, st);
        return { text: null, judgedBy: 'none', error: 'NIM_RPM_COOLDOWN' };
      }
      try {
        const t0 = Date.now();
        const payload: Record<string, unknown> = {
          model,
          messages,
          max_tokens: opts?.maxTokens ?? 1800,
          temperature: opts?.temperature ?? 0.4,
        };
        // Nemotron reasoning models burn the whole token budget thinking aloud
        // unless thinking is disabled (documented NIM param, verified 2026-10).
        if (/nemotron/i.test(model)) payload.chat_template_kwargs = { enable_thinking: false };
        const res = await fetch(`${BASE}/chat/completions`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${keys[i]}` },
          body: JSON.stringify(payload),
          // never let a slow/hung NVIDIA call block the user request chain
          signal: AbortSignal.timeout(Math.min(opts?.timeoutMs ?? 45_000, remaining)),
        });
        const ms = Date.now() - t0;

        if (res.status === 429) {
          // rate limited → count it, try the next model (not key) first
          console.log(`nim:v2 429 ${model} ${ms}ms`);
          st.rpmCount += 1;
          st.lastAttempt = { at: new Date().toISOString(), model, status: 429, ms };
          continue;
        }
        if (res.status === 401 || res.status === 402) {
          console.log(`nim:v2 ${res.status} ${model} ${ms}ms — key tripped`);
          st.trippedKeys.push(i); // key dead for the day
          st.lastAttempt = { at: new Date().toISOString(), model, status: res.status, ms };
          continue;
        }
        if (res.status === 404) {
          // unknown/unentitled model id on this account → stop offering it today
          if (!st.trippedModels.includes(model)) st.trippedModels.push(model);
          st.lastAttempt = { at: new Date().toISOString(), model, status: 404, ms };
          continue;
        }
        if (res.status >= 500) {
          console.log(`nim:v2 5xx ${model} ${res.status} ${ms}ms`);
          st.lastAttempt = { at: new Date().toISOString(), model, status: res.status, ms };
          continue; // transient infra issue → next model
        }
        if (!res.ok) {
          const bodyTxt = await res.text().catch(() => '');
          console.log(`nim:v2 non-ok ${model} status=${res.status} ${ms}ms body=${bodyTxt.slice(0, 200)}`);
          st.lastAttempt = { at: new Date().toISOString(), model, status: res.status, ms };
          continue;
        }

        st.rpmCount += 1;
        st.lastAttempt = { at: new Date().toISOString(), model, status: res.status, ms };
        await saveState(env, st);
        const data = (await res.json()) as {
          choices?: { message?: { content?: string; reasoning_content?: string } }[];
        };
        let text = data.choices?.[0]?.message?.content;
        if (!text || !String(text).trim()) text = data.choices?.[0]?.message?.reasoning_content;
        if (text && String(text).trim()) {
          console.log(`nim:v2 ok ${model} ${res.status} ${ms}ms head=${String(text).slice(0, 240)}`);
          return { text: String(text).trim(), judgedBy: 'nvidia_ai', modelUsed: model };
        }
        console.log(`nim:v2 empty ${model} ${res.status} ${ms}ms body=${JSON.stringify(data).slice(0, 240)}`);
      } catch (e: unknown) {
        // network error / abort → record WHY, then next key
        const err = e instanceof Error ? e : new Error(String(e));
        st.lastAttempt = { at: new Date().toISOString(), model, status: `throw:${err.name}:${err.message}`.slice(0, 120), ms: 0 };
      }
    }
  }
  await saveState(env, st);
  console.log(`nim:v2 unavailable last=${JSON.stringify(st.lastAttempt)}`);
  return { text: null, judgedBy: 'none', error: 'NIM_UNAVAILABLE' };
}

/** Extracts the first JSON object from a model reply (tolerates ```json fences). */
export function extractJson<T>(raw: string): T | null {
  const cleaned = raw.replace(/```json/gi, '```').replace(/```/g, '').trim();
  const start = cleaned.indexOf('{');
  const last = cleaned.lastIndexOf('}');
  if (start === -1 || last <= start) return null;
  try {
    return JSON.parse(cleaned.slice(start, last + 1)) as T;
  } catch {
    return null;
  }
}

export interface NimPoolStatus {
  keys: number;
  rpmCount: number;
  rpmMinute: string;
  trippedKeys: number[];
  trippedModels: string[];
  configured: boolean;
  lastAttempt?: { at: string; model: string; status: number | string; ms: number } | null;
}

export async function nimStatus(env: Env): Promise<NimPoolStatus> {
  const keys = keyList(env);
  const st = await loadState(env);
  return {
    keys: keys.length,
    rpmCount: st.rpmCount,
    rpmMinute: st.rpmMinute,
    trippedKeys: st.trippedKeys,
    trippedModels: st.trippedModels,
    configured: keys.length > 0,
    lastAttempt: st.lastAttempt ?? null,
  };
}
