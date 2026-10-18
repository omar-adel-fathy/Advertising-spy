// AdSpyer backend bindings
export interface Env {
  DB: D1Database;
  CACHE: KVNamespace;
  ASSETS: Fetcher;
  /** Cloudflare Workers AI (Whisper speech-to-text) — optional */
  AI?: { run(model: string, input: Record<string, unknown>): Promise<unknown> };

  SITE_URL: string;
  APIFY_ACTOR_TIKTOK: string;
  APIFY_ACTOR_INSTAGRAM: string;
  APIFY_ACTOR_YOUTUBE: string;
  APIFY_ACTOR_META_ADS: string;
  DAILY_ANALYSES: string;
  DAILY_SCOOPS: string;
  DAILY_HARVEST: string;
  DAILY_BRANDKITS?: string;
  DAILY_AGENT?: string;
  DAILY_INSPECT?: string;
  AGENT_MODELS?: string;

  APIFY_API_KEYS?: string;
  NIM_API_KEYS?: string;
  NIM_MODELS?: string;
  /** optional multimodal chain override for requests that carry image parts */
  NIM_VISION_MODELS?: string;
  // Optional cost-tuning for the Apify pool (all have safe defaults):
  APIFY_BUDGET_USD_PER_KEY?: string; // skip keys at/over this real USD spend (default 4.5 of the $5 free credit)
  APIFY_CACHE_TTL_H?: string; // result-cache hours (default 6)
  APIFY_USAGE_TTL_H?: string; // hours between real usage readings per key (default 6)
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  ADMIN_USER?: string;
  /** Optional alias for ADMIN_USER (e.g. an email) accepted at admin login. */
  ADMIN_USER_ALT?: string;
  ADMIN_PASSWORD?: string;
  JWT_SECRET?: string;
  DEMO_MODE?: string;
}

export const PLATFORMS = ['tiktok', 'instagram', 'youtube', 'meta'] as const;
export type Platform = (typeof PLATFORMS)[number];

export const SOURCE_KEYS = [...PLATFORMS] as unknown as string[];
