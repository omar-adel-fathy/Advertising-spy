// Apify integration with a rotating API-key pool (up to 10 keys).
//
// Cost strategy (verified against official docs, 2026-10):
//  - Every key is a free Apify account: ~$5 platform credit / monthly cycle.
//    GET /v2/users/me/usage/monthly?token=KEY returns that key's REAL spend in
//    USD (`data.totalUsageCreditsUsd*`) — no estimates needed.
//  - Auto-routing: prefer the key with the LOWEST real monthly spend; skip keys
//    that reached the per-key budget (APIFY_BUDGET_USD_PER_KEY, default 4.5 USD
//    — margin below the 5 USD free credit). Usage is fetched at most once per
//    key per APIFY_USAGE_TTL_H (default 6h) and cached in KV.
//  - Reactive safety net unchanged: 401/402/403/429/5xx (or a "limit" body)
//    trips the key out of the pool for the day — across all requests, because
//    the pool state lives in KV.
//  - Every external result is cached in KV; sync runs (run-sync-get-dataset-
//    items) are used so each scrape is a single API call.
import { Env } from './env';

export interface PoolKeyState {
  usedToday: number; // runs today
  runsTotal: number;
  runsThisMonth: number; // observability — real $ comes from the usage API
  monthKey: string; // 'YYYY-MM' the runsThisMonth counter belongs to
  disabled: boolean; // tripped by limit
  disabledAt: number; // ms
  cooldownUntil: number; // ms
  lastError?: string; // last failure observed on this key (diagnostics/admin)
}

const POOL_STATE_KEY = 'apify:pool:state';
export const MANAGED_KEYS_KEY = 'apify:pool:keys';
export const MAX_POOL_KEYS = 10;

/** Key id that is safe to show/exchange with the client (never the raw secret). */
export function maskKey(k: string): string {
  return k.length > 14 ? `${k.slice(0, 10)}…${k.slice(-4)}` : `${k.slice(0, 3)}…${k.slice(-2)}`;
}

function keyList(env: Env): string[] {
  return (env.APIFY_API_KEYS ?? '')
    .split(',')
    .map((k) => k.trim())
    .filter(Boolean)
    .slice(0, MAX_POOL_KEYS);
}

/** Managed (admin-stored) keys take priority; the deployment env secret is the fallback. */
export async function getKeys(env: Env): Promise<{ keys: string[]; managed: boolean }> {
  const raw = await env.CACHE.get(MANAGED_KEYS_KEY);
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as { keys?: unknown };
      const keys = Array.isArray(parsed.keys)
        ? parsed.keys.filter((k): k is string => typeof k === 'string' && k.trim().length >= 12).map((k) => k.trim())
        : [];
      if (keys.length) return { keys: keys.slice(0, MAX_POOL_KEYS), managed: true };
    } catch {
      /* corrupted entry → env fallback */
    }
  }
  return { keys: keyList(env), managed: false };
}

/** Whether any usable key exists (managed KV pool first, env secret fallback). */
export async function hasApifyKeys(env: Env): Promise<boolean> {
  return (await getKeys(env)).keys.length > 0;
}

/** Persists the admin-managed key list (private: KV only, never returned raw). */
export async function saveKeys(env: Env, keys: string[]): Promise<void> {
  const unique = [...new Set(keys.map((k) => k.trim()).filter((k) => k.length >= 12))].slice(0, MAX_POOL_KEYS);
  await env.CACHE.put(MANAGED_KEYS_KEY, JSON.stringify({ keys: unique }));
}

/** Clears per-key trip/cooldown state (admin action, or the daily reset handles it anyway). */
export async function resetPoolState(env: Env): Promise<void> {
  await env.CACHE.delete(POOL_STATE_KEY);
}

/** Loose sanity check for an Apify token (apify_api_… or any ≥12-char opaque secret). */
export function plausibleKey(k: string): boolean {
  const s = k.trim();
  return s.length >= 12 && s.length <= 80 && !/\s/.test(s);
}

export function dayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function monthNow(): string {
  return new Date().toISOString().slice(0, 7);
}

function fresh(): PoolKeyState {
  return { usedToday: 0, runsTotal: 0, runsThisMonth: 0, monthKey: monthNow(), disabled: false, disabledAt: 0, cooldownUntil: 0 };
}

/** True when the HTTP status itself means "this key is at/over a limit".
 * Deliberately status-only: body-text sniffing (limit/credit/…) used to false-trip
 * keys on ordinary input-validation 400s and locked the whole pool out for a day. */
function isLimitStatus(status: number): boolean {
  return [401, 402, 403, 407, 429].includes(status);
}

/** Loads pool state keyed by masked key (survives key additions/removals); resets counters on day/month change. */
async function loadState(env: Env, keys: string[]): Promise<PoolKeyState[]> {
  // KV returns a string unless asked for JSON — without this the state (trips,
  // cooldowns, lastError) was silently dropped on every request.
  const raw = await env.CACHE.get<{ day: string; byKey?: Record<string, PoolKeyState> }>(POOL_STATE_KEY, 'json');
  const map = raw?.byKey ?? {};
  const sameDay = raw?.day === dayKey();
  const month = monthNow();
  return keys.map((k) => {
    const st = map[maskKey(k)];
    const base = st ?? fresh();
    return {
      ...base,
      usedToday: sameDay ? base.usedToday : 0,
      runsThisMonth: base.monthKey === month ? base.runsThisMonth : 0,
      monthKey: month,
      disabled: sameDay ? base.disabled : false,
      disabledAt: sameDay ? base.disabledAt : 0,
      cooldownUntil: sameDay ? base.cooldownUntil : 0,
    };
  });
}

async function saveState(env: Env, keys: string[], states: PoolKeyState[]): Promise<void> {
  const byKey: Record<string, PoolKeyState> = {};
  keys.forEach((k, i) => (byKey[maskKey(k)] = states[i]));
  await env.CACHE.put(POOL_STATE_KEY, JSON.stringify({ day: dayKey(), byKey }));
}

// ---------------------------------------------------------------- budget

export function budgetUsdPerKey(env: Env): number {
  const n = parseFloat(env.APIFY_BUDGET_USD_PER_KEY ?? '4.5');
  return Number.isFinite(n) && n > 0 ? n : 4.5; // $5 free credit minus safety margin
}

/** Max USD a single actor run may charge (default 0.60 — Apify rejects caps under the
 * actor's own minimum, currently $0.50, with a 400 max-total-charge-usd-below-minimum). */
export function maxRunUsd(env: Env): number {
  const n = parseFloat((env as unknown as Record<string, string | undefined>).APIFY_MAX_RUN_USD ?? '0.6');
  return Number.isFinite(n) && n > 0 ? n : 0.6;
}

/** Reads a key's REAL monthly spend from Apify (cached; null when unreadable — never invented). */
export async function keyUsageUsd(env: Env, key: string, ttlSec?: number): Promise<number | null> {
  const cacheKey = `apify:usage:${maskKey(key)}`;
  if (!ttlSec) ttlSec = Math.max(1, parseInt(env.APIFY_USAGE_TTL_H ?? '6', 10) || 6) * 3600;
  const hit = await env.CACHE.get(cacheKey);
  if (hit) return hit === 'unknown' ? null : parseFloat(hit);
  try {
    // NOTE: no AbortSignal here — miniflare wedges whole-VM on signal aborts; production
    // Workers kill failing subrequests on their own, and the failure path is handled below.
    const res = await fetch('https://api.apify.com/v2/users/me/usage/monthly?token=' + encodeURIComponent(key), {
      headers: { Accept: 'application/json' },
    });
    if (res.ok) {
      const d = (await res.json()) as {
        data?: { totalUsageCreditsUsdAfterVolumeDiscount?: number; totalUsageCreditsUsdBeforeVolumeDiscount?: number };
      };
      const usd = d.data?.totalUsageCreditsUsdAfterVolumeDiscount ?? d.data?.totalUsageCreditsUsdBeforeVolumeDiscount ?? null;
      if (typeof usd === 'number' && Number.isFinite(usd)) {
        await env.CACHE.put(cacheKey, String(usd), { expirationTtl: ttlSec });
        return usd;
      }
    }
    await env.CACHE.put(cacheKey, 'unknown', { expirationTtl: 1800 }); // retry in 30 min on failure
    return null;
  } catch {
    return null;
  }
}

export interface PoolStatus {
  totalKeys: number;
  budgetUsdPerKey: number;
  perKey: (PoolKeyState & { masked: string; usageUsd: number | null })[];
}

/** Pool status enriched with each key's real monthly spend (single fetch wave). */
export async function poolStatus(env: Env): Promise<(PoolStatus & { managed: boolean }) | null> {
  const { keys, managed } = await getKeys(env);
  if (!keys.length) return null;
  const states = await loadState(env, keys);
  const budget = budgetUsdPerKey(env);
  const withUsage = await Promise.all(
    states.map(async (s, i) => ({
      ...s,
      masked: maskKey(keys[i]),
      usageUsd: await keyUsageUsd(env, keys[i]),
    })),
  );
  return {
    totalKeys: keys.length,
    managed,
    budgetUsdPerKey: budget,
    perKey: withUsage,
  };
}

interface RunResult<T> {
  ok: boolean;
  items: T | null;
  error?: string;
  keyUsedIndex?: number;
  allKeysExhausted?: boolean;
  /** HTTP status of the last failed attempt (diagnostics for admin/UX). */
  lastStatus?: number;
}

export function actorForPlatform(env: Env, platform: string): string {
  switch (platform) {
    case 'tiktok':
      return env.APIFY_ACTOR_TIKTOK ?? 'clockworks/tiktok-scraper';
    case 'instagram':
      return env.APIFY_ACTOR_INSTAGRAM ?? 'apify/instagram-scraper';
    case 'youtube':
      // jungle/youtube-video-scraper no longer exists on the store (404, verified 2026-10)
      return env.APIFY_ACTOR_YOUTUBE ?? 'api-ninja/youtube-search-scraper';
    case 'meta':
      // lexis-solutions/facebook-ads-scraper no longer exists on the store (404, verified 2026-10)
      return env.APIFY_ACTOR_META_ADS ?? 'apify/facebook-ads-scraper';
    default:
      return env.APIFY_ACTOR_TIKTOK ?? 'clockworks/tiktok-scraper';
  }
}

/**
 * Runs an Apify actor with the key pool.
 * Key order = real monthly USD spend, LOWEST first (budget-aware auto-routing);
 * keys at/over APIFY_BUDGET_USD_PER_KEY are skipped; keys tripped by a limit are
 * skipped for the day. A failing key is trips the pool to the next automatically.
 */
export async function apifyRun<T = unknown>(
  env: Env,
  actorId: string,
  input: Record<string, unknown>,
  opts?: { timeoutSec?: number },
): Promise<RunResult<T>> {
  const { keys } = await getKeys(env);
  if (!keys.length) return { ok: false, items: null, error: 'NO_APIFY_KEYS' };
  if (!/^[\w~^-]+\/[\w~^-]+$/.test(actorId) && !/^[\w~^-]+$/.test(actorId)) {
    return { ok: false, items: null, error: 'BAD_ACTOR_ID' };
  }

  const states = await loadState(env, keys);
  const budget = budgetUsdPerKey(env);
  const now = Date.now();

  // Real monthly spend per key (KV-cached, so the fetch wave is at most 1/key/6h).
  const usages = await Promise.all(keys.map((k) => keyUsageUsd(env, k)));

  // Eligible keys: not tripped/cooled-down AND under the per-key USD budget.
  const healthy = states
    .map((st, i) => ({ i, usage: usages[i], runsThisMonth: states[i].runsThisMonth }))
    .filter(({ i }) => !(states[i].cooldownUntil > now || (states[i].disabled && states[i].disabledAt > now - 86400000)));
  let eligible = healthy.filter(({ usage }) => usage == null || usage < budget);
  // Last resort: every healthy key is past the soft budget (default 4.5 of the 5 USD
  // free credit). Try the least-spent one rather than failing outright — Apify itself
  // will answer 402 if it is truly empty, and that trips the key for real.
  if (!eligible.length && healthy.length) {
    eligible = [[...healthy].sort((a, b) => (a.usage ?? 0) - (b.usage ?? 0))[0]];
  }

  // Cheapest measured key first; ties/unmeasured keys fall back to round-robin by usage.
  const order = [...eligible]
    .sort(
      (a, b) =>
        (a.usage ?? Number.POSITIVE_INFINITY) - (b.usage ?? Number.POSITIVE_INFINITY) ||
        a.runsThisMonth - b.runsThisMonth,
    )
    .map(({ i }) => i);

  let attempted = 0; // keys actually tried this run
  let trippedOrTransient = 0; // attempts that ended with the key out of rotation
  let lastStatus: number | undefined;

  for (const idx of order) {
    const st = states[idx];
    attempted += 1;

    // Hard per-run spend/size caps (pay-per-event/result actors): no single run may eat a key's credit.
    const call = (chargeUsd: number) =>
      fetch(
        `https://api.apify.com/v2/acts/${actorID(actorId)}/run-sync-get-dataset-items?token=${encodeURIComponent(keys[idx])}&timeout=${opts?.timeoutSec ?? 240}&maxTotalChargeUsd=${chargeUsd}&maxItems=40`,
        { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) },
      );
    try {
      let res: Response;
      let text: string;
      try {
        res = await call(maxRunUsd(env));
        text = await res.text();
        // the actor raised its minimum charge cap → retry once at exactly that minimum
        const min = res.status === 400 ? chargeMinimum(text) : null;
        if (min !== null && min <= 2) {
          res = await call(min);
          text = await res.text();
        }
      } catch (e) {
        // network error → record for diagnostics ONLY (no trip — the key is fine)
        st.lastError = e instanceof Error ? `net:${e.message.slice(0, 60)}` : 'net:error';
        await saveState(env, keys, states);
        continue;
      }

      if (res.ok) {
        st.usedToday += 1;
        st.runsTotal += 1;
        st.runsThisMonth += 1;
        st.disabled = false;
        await env.CACHE.delete(`apify:usage:${maskKey(keys[idx])}`); // next routing decision re-reads the real spend
        await saveState(env, keys, states);
        try {
          return { ok: true, items: JSON.parse(text) as T, keyUsedIndex: idx };
        } catch {
          return { ok: false, items: null, error: 'APIFY_BAD_JSON', keyUsedIndex: idx };
        }
      }

      lastStatus = res.status;
      const { type: errType, message: errMsg } = parseApifyError(text);
      const detail = `${res.status}${errType ? ':' + errType : ''}${errMsg ? ' ' + errMsg.slice(0, 120) : ''}`;
      st.lastError = detail;
      // Actor-level problems (not rented / paid actor / bad input / missing actor) hit
      // EVERY key identically — don't trip keys and don't burn the rest of the pool.
      if (ACTOR_LEVEL_ERRORS.test(errType) || res.status === 404 || res.status === 400) {
        await saveState(env, keys, states);
        return { ok: false, items: null, error: 'APIFY_FAILED', lastStatus, keyUsedIndex: idx };
      }
      if (isLimitStatus(res.status) && res.status !== 429) {
        // auth/payment/entitlement → key out of rotation for the day
        st.disabled = true;
        st.disabledAt = now;
        st.cooldownUntil = now + 86400000;
      } else if (res.status === 429 || res.status >= 500) {
        // rate limit / transient upstream → healthy key, brief cooldown only
        st.cooldownUntil = now + 10 * 60_000;
      }
      // other 4xx (408 timeout…) — key stays eligible
      await saveState(env, keys, states);
      if (isLimitStatus(res.status) || res.status >= 500) trippedOrTransient += 1;
    } catch (e) {
      // non-fetch throw (should not happen) → record for diagnostics + next key
      st.lastError = e instanceof Error ? `net:${e.message.slice(0, 60)}` : 'net:error';
      await saveState(env, keys, states);
    }
  }
  await saveState(env, keys, states);
  if (trippedOrTransient >= attempted) {
    // every candidate key is genuinely out of rotation
    return { ok: false, items: null, error: 'ALL_KEYS_EXHAUSTED', allKeysExhausted: true, lastStatus };
  }
  return { ok: false, items: null, error: 'APIFY_FAILED', lastStatus };
}

/** "Maximum cost per run is less than the allowed minimum of $0.50" → 0.5 */
function chargeMinimum(text: string): number | null {
  const { type, message } = parseApifyError(text);
  if (!/max-total-charge-usd-below-minimum/i.test(type)) return null;
  const n = parseFloat(/\$\s*([\d.]+)/.exec(message)?.[1] ?? '');
  return Number.isFinite(n) && n > 0 ? n : null;
}

const ACTOR_LEVEL_ERRORS = /actor-is-not-rented|actor-not-found|record-not-found|invalid-input|schema-validation|actor-memory-limit|insufficient-permissions/i;

function parseApifyError(text: string): { type: string; message: string } {
  try {
    const e = (JSON.parse(text) as { error?: { type?: string; message?: string } }).error;
    return { type: e?.type ?? '', message: e?.message ?? '' };
  } catch {
    return { type: '', message: text.slice(0, 120) };
  }
}

/** Normalizes legacy "apify/actor" names to "apify~actor" which the v2 acts API also accepts. */
function actorID(actorId: string): string {
  const idx = actorId.indexOf('/');
  return idx > 0 ? `${actorId.slice(0, idx)}~${actorId.slice(idx + 1)}` : actorId;
}

export function apifyCacheTtlSec(env: Env, hoursDefault: number): number {
  const h = parseInt(env.APIFY_CACHE_TTL_H ?? '', 10);
  return Math.max(1, Number.isFinite(h) && h > 0 ? h : hoursDefault) * 3600;
}

/** KV read-through cache to minimize Apify usage. */
export async function cachedRun<T>(
  env: Env,
  actorId: string,
  input: Record<string, unknown>,
  ttlSec = 6 * 3600,
  opts?: { timeoutSec?: number },
): Promise<RunResult<T>> {
  const cacheKey = `apify:res:${actorId}:${stableHash(JSON.stringify(input))}`;
  const hit = await env.CACHE.get(cacheKey);
  if (hit) {
    try {
      return { ok: true, items: JSON.parse(hit) as T, keyUsedIndex: -1 };
    } catch {
      /* fall through */
    }
  }
  const run = await apifyRun<T>(env, actorId, input, opts);
  if (run.ok && run.items != null) await env.CACHE.put(cacheKey, JSON.stringify(run.items), { expirationTtl: ttlSec });
  return run;
}

function stableHash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16) + '_' + s.length.toString(16);
}
