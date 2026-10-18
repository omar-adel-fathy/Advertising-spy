// Typed API client for the AdSpyer backend (same-origin /api/*).
import { trackHeaders } from './tracker';
export interface MediaItem {
  id: string;
  source: string;
  type: 'video' | 'image';
  contentType: string;
  thumbnail: string;
  videoUrl?: string;
  title: string;
  author: string;
  caption: string;
  hook: string;
  niche: string;
  url: string;
  metrics: { views: number; likes: number; comments: number; shares: number; saves: number };
  publishedAt: string;
  /** decision state from the moderation pipeline — 'pending' = user-scrubbed, in review */
  status?: string;
  /** every creative file in the ad/post (carousel cards, extra videos) */
  media?: { type: 'video' | 'image'; url: string; poster?: string }[];
  avatar?: string;
  link?: string;
  cta?: string;
  runningDays?: number;
  active?: boolean;
  platforms?: string[];
  organic?: boolean;
}

/** One Meta advertiser page — step 1 of the Ad Library flow (search → pick the page). */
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

/** Same-origin proxy URL for a platform CDN creative (inline view, or `download` as a file). */
export function mediaProxy(url: string, download?: string): string {
  return `/api/spy/media?url=${encodeURIComponent(url)}${download ? `&dl=1&name=${encodeURIComponent(download)}` : ''}`;
}

export interface AgentHook {
  type: string;
  text: string;
  why: string;
  platform: string;
}

export interface AgentReport {
  summary: string;
  competitors: { name: string; evidence: string; origin: 'scraped' | 'provided' }[];
  marketPatterns: string[];
  hooks: AgentHook[];
  objections: { objection: string; fix: string }[];
  plan: { step: string; action: string; detail: string }[];
  applyToBrand?: {
    tone?: string;
    tagline?: string;
    niche?: string;
    description?: string;
    character?: string;
    audience?: string;
    colors?: { primary: string; secondary: string };
    keywords?: string[];
  };
}

export interface BrandKit {
  name?: string;
  tagline?: string;
  niche?: string;
  tone?: string;
  description?: string;
  character?: string;
  audience?: string;
  colors?: { primary: string; secondary: string };
  keywords?: string[];
}

export interface Fact {
  value: number | string;
  source: string;
  sourceLabel: string;
  confidence: 'high' | 'medium' | 'low';
}

export interface AnalysisStep {
  step: string;
  label: string;
  detail: string;
}

export interface AnalysisResult {
  score: number;
  grade: string;
  contentType: string;
  contentTypeNote: string;
  hookType: string;
  hookText: string;
  hookOpener: string;
  breakdown: { label: string; value: number; max: number; note: string }[];
  signals: string[];
  structure: AnalysisStep[];
  pros: string[];
  cons: string[];
  objections: { objection: string; fix: string }[];
  whatToLearn: string[];
  howToCompete: string[];
  recommendation: string;
  rewriteHook?: string;
  facts?: Record<string, Fact>;
  transcript?: string;
  visual?: string;
  judgedBy: 'nvidia_ai' | 'heuristic';
  sourceNote: string;
}

export interface RemixResult {
  hook: string;
  script: string[];
  cta: string;
  tips: string[];
}

export interface Me {
  user: {
    id: string;
    email: string;
    name: string;
    picture: string;
    provider: string;
    consentAt: string | null;
  };
  configured: { google: boolean; apify: boolean; nim: boolean };
}

export interface SavedHook {
  id: string;
  text: string;
  hookType: string;
  source: string;
  author: string;
  savedAt: string;
  /** the full creative, so a saved ad stays viewable (older saves carry text only) */
  item?: MediaItem;
}

export interface Brand {
  name: string;
  description: string;
  niche: string;
  tone: string;
  // extended kit fields — all optional so older profiles stay valid
  tagline?: string;
  character?: string;
  audience?: string;
  colors?: { primary: string; secondary: string };
  keywords?: string[];
  kitSource?: string;
}

export interface AdminListing {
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
  status: string;
  created_at: string;
}

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...trackHeaders() },
    ...init,
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    const e = new Error(data?.error ?? `HTTP_${res.status}`) as Error & { code?: string; status?: number };
    e.code = data?.error ?? `HTTP_${res.status}`;
    e.status = res.status;
    throw e;
  }
  return data;
}

/** A real creative the agent found — shown inline in the chat (paid ad or organic post). */
export interface FoundAd {
  n: number;
  id: string;
  platform: string;
  organic: boolean;
  type: 'video' | 'image';
  author: string;
  hook: string;
  caption: string;
  thumbnail: string;
  videoUrl?: string;
  views: number;
  likes: number;
  comments: number;
  url: string;
  publishedAt: string;
  runningDays?: number;
  media?: { type: 'video' | 'image'; url: string; poster?: string }[];
  avatar?: string;
  link?: string;
  cta?: string;
  visual?: string;
  transcript?: string;
  why?: string;
  beats?: string[];
  genPrompt?: string;
}
export interface ChatSummary {
  id: string;
  title: string;
  updated_at: string;
}

export interface AgentStep {
  id: string;
  text: string;
  state: 'run' | 'ok' | 'fail';
}
export type AgentRunResult = {
  chat?: { text: string; judgedBy: string };
  ads?: FoundAd[];
  report?: AgentReport;
  judgedBy?: string;
  aiError?: string;
  remainingToday: number;
  data?: { scanned: number; hooks: number; niche: string; nicheMatched?: boolean; livePulled?: number; liveQueries?: string[]; liveError?: string };
};

/** Streams the agent: live steps (what it is doing) then the final answer. Falls back to plain JSON. */
async function agentStream(body: Record<string, unknown>, onStep: (s: AgentStep) => void, onAds?: (ads: FoundAd[]) => void): Promise<AgentRunResult> {
  const res = await fetch('/api/agent/run', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...trackHeaders() },
    body: JSON.stringify({ ...body, stream: true }),
  });
  const ctype = res.headers.get('content-type') ?? '';
  if (!res.ok || !ctype.includes('ndjson') || !res.body) {
    const data = (await res.json().catch(() => ({}))) as AgentRunResult & { error?: string };
    if (!res.ok) {
      const e = new Error(data?.error ?? `HTTP_${res.status}`) as Error & { code?: string };
      e.code = data?.error ?? `HTTP_${res.status}`;
      throw e;
    }
    return data;
  }
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  let final: AgentRunResult | null = null;
  const handle = (line: string) => {
    if (!line.trim()) return;
    let ev: { t: string; code?: string } & Record<string, unknown>;
    try {
      ev = JSON.parse(line);
    } catch {
      return;
    }
    if (ev.t === 'step') onStep(ev as unknown as AgentStep);
    else if (ev.t === 'ads') onAds?.((ev as unknown as { ads: FoundAd[] }).ads ?? []);
    else if (ev.t === 'done') final = ev as unknown as AgentRunResult;
    else if (ev.t === 'error') {
      const e = new Error(ev.code ?? 'AGENT_CRASH') as Error & { code?: string };
      e.code = ev.code ?? 'AGENT_CRASH';
      throw e;
    }
  };
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    const lines = buf.split('\n');
    buf = lines.pop() ?? '';
    lines.forEach(handle);
  }
  handle(buf);
  if (!final) {
    const e = new Error('STREAM_ENDED') as Error & { code?: string };
    e.code = 'STREAM_ENDED';
    throw e;
  }
  return final;
}

export const api = {
  agentRunStream: agentStream,
  agentChats: () => req<{ chats: ChatSummary[] }>('/agent/chats'),
  agentChatGet: (id: string) => req<{ id: string; title: string; turns: unknown[] }>(`/agent/chats/${encodeURIComponent(id)}`),
  agentChatSave: (id: string, title: string, turns: unknown[]) =>
    req<{ ok: true }>(`/agent/chats/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify({ title, turns }) }),
  agentChatDelete: (id: string) => req<{ ok: true }>(`/agent/chats/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  agentInspect: (b: Partial<FoundAd> & { type: string; lang: string; frames?: string[] }) =>
    req<{ visual?: string; transcript?: string; why?: string; beats?: string[]; genPrompt?: string }>('/agent/inspect', { method: 'POST', body: JSON.stringify(b) }),
  agentMemory: () => req<{ notes: string[] }>('/agent/memory'),
  agentMemoryClear: () => req<{ ok: true }>('/agent/memory', { method: 'DELETE' }),
  me: () => req<Me>('/auth/me'),
  demo: () => req<{ user: { id: string } }>('/auth/demo', { method: 'POST' }),
  register: (body: { email: string; password: string; name?: string; consent: boolean; locale?: string }) =>
    req<{ user: { id: string } }>('/auth/register', { method: 'POST', body: JSON.stringify(body) }),
  login: (body: { email: string; password: string; consent?: boolean }) =>
    req<{ user: { id: string } }>('/auth/login', { method: 'POST', body: JSON.stringify(body) }),
  logout: () => req<{ ok: true }>('/auth/logout', { method: 'POST' }),

  spyLookup: (platform: string, q: string, opts?: { pageId?: string; country?: string }) =>
    req<{ items: MediaItem[]; cached: boolean; remainingToday: number }>(
      `/spy/lookup?platform=${encodeURIComponent(platform)}&q=${encodeURIComponent(q)}${opts?.pageId ? `&pageId=${encodeURIComponent(opts.pageId)}` : ''}${opts?.country ? `&country=${encodeURIComponent(opts.country)}` : ''}`,
    ),
  spyAdvertisers: (q: string, country?: string) =>
    req<{ items: Advertiser[]; country: string }>(`/spy/advertisers?q=${encodeURIComponent(q)}${country ? `&country=${encodeURIComponent(country)}` : ''}`),
  spyProfiles: (q: string, platform?: string) =>
    req<{ hits: { platform: string; handle: string; url: string }[]; platform: string }>(
      `/spy/profiles?q=${encodeURIComponent(q)}${platform ? `&platform=${encodeURIComponent(platform)}` : ''}`,
    ),

  analyzeScript: (body: { text: string; lang: string; item?: Partial<MediaItem> }) =>
    req<{ result: AnalysisResult; judgedBy: string; cached: boolean; remainingToday: number; aiError?: string }>('/analysis/script', {
      method: 'POST',
      body: JSON.stringify(body),
      // the server answers within ~70s by design; never leave the button spinning forever
      signal: AbortSignal.timeout(100_000),
    }),

  remix: (body: { text: string; brand?: string; lang: string; tone?: string }) =>
    req<{ result: RemixResult; judgedBy: string }>('/analysis/remix', { method: 'POST', body: JSON.stringify(body) }),

  savedList: () => req<{ items: SavedHook[] }>('/account/saved'),
  savedAdd: (payload: Partial<SavedHook>) => req<{ ok: true; id?: string }>('/account/saved', { method: 'POST', body: JSON.stringify(payload) }),
  savedDelete: (id: string) => req<{ ok: true }>(`/account/saved/${id}`, { method: 'DELETE' }),

  brandGet: () => req<{ brand: Brand | null }>('/account/brand'),
  brandSet: (brand: Brand) => req<{ ok: true }>('/account/brand', { method: 'PUT', body: JSON.stringify(brand) }),

  agentRun: (body: {
    message: string;
    mode: 'chat' | 'report';
    lang: string;
    competitors?: string[];
    attachments?: { name: string; text: string; images?: string[] }[];
    history?: { role: 'user' | 'assistant'; text: string }[];
  }) =>
    req<{
      chat?: { text: string; judgedBy: string };
      report?: AgentReport;
      judgedBy?: string;
      aiError?: string;
      remainingToday: number;
      data?: { scanned: number; hooks: number; niche: string; nicheMatched?: boolean; livePulled?: number; liveQueries?: string[]; liveError?: string };
    }>('/agent/run', { method: 'POST', body: JSON.stringify(body) }),

  brandkitGenerate: (body: {
    profile?: { name?: string; description?: string; niche?: string };
    docs?: { name: string; text: string }[];
    lang: string;
  }) => req<{ kit: BrandKit; judgedBy: string; remainingToday: number }>('/brandkit/generate', { method: 'POST', body: JSON.stringify(body) }),

  onboardingDone: (done: boolean) => req<{ ok: true; done: boolean }>('/account/onboarding', { method: 'POST', body: JSON.stringify({ done }) }),

  adsFeed: (filters?: { niche?: string; source?: string }) => {
    const p = new URLSearchParams();
    if (filters?.niche) p.set('niche', filters.niche);
    if (filters?.source) p.set('source', filters.source);
    return req<{ items: MediaItem[] }>(`/ads/feed?${p.toString()}`);
  },
  adsFilters: () => req<{ niches: string[]; sources: string[] }>('/ads/filters'),
  harvest: (body: { platform: string; niche: string; query: string }) =>
    req<{ ok: true; harvested: number }>('/ads/harvest', { method: 'POST', body: JSON.stringify(body) }),

  adminGet: <T = any>(path: string) => req<T>(`/admin${path}`),
  adminLogin: (body: { user: string; password: string }) => req<{ ok: true }>('/admin/login', { method: 'POST', body: JSON.stringify(body) }),
  adminLogout: () => req<{ ok: true }>('/admin/logout', { method: 'POST' }),
  adminCheck: () => req<{ admin: boolean }>('/admin/check'),
  adminListings: (status: string) => req<{ items: AdminListing[] }>(`/admin/listings?status=${status}`),
  adminDecide: (id: string, decision: string) => req<{ ok: true }>(`/admin/listings/${id}/decide`, { method: 'POST', body: JSON.stringify({ decision }) }),
  adminStats: () => req<{ users: number; listings: { pending: number; approved: number; featured: number; rejected: number }; savedHooks: number }>('/admin/stats'),
  adminPool: () =>
    req<{
      apify: { totalKeys: number; perKey?: { masked: string; usedToday: number; runsTotal: number; disabled: boolean; lastError?: string | null }[] } | null;
      nim: { keys: number; configured: boolean; rpmCount?: number; trippedModels?: string[]; trippedKeys?: number[]; lastAttempt?: { at: string; model: string; status: number | string; ms: number } | null } | null;
    }>('/admin/pool'),
  adminUsers: () => req<{ items: { id: string; email: string; name: string; provider: string; locale: string; consent_at: string | null; created_at: string }[] }>('/admin/users'),
  adminAudit: () => req<{ items: { at: string; who: string; action: string; detail?: string }[] }>('/admin/audit'),
  apifyKeys: () => req<{ managed: { total: number; budgetUsdPerKey: number; perKey: { masked: string; usedToday: number; runsTotal: number; disabled: boolean; usageUsd: number | null; overBudget: boolean; lastError?: string | null }[] }; envFallback: number }>('/admin/apify/keys'),
  apifyKeysAdd: (keys: string[]) => req<{ ok: true; total: number }>('/admin/apify/keys', { method: 'POST', body: JSON.stringify({ keys }) }),
  apifyKeyRemove: (masked: string) => req<{ ok: true; total: number }>(`/admin/apify/keys/${encodeURIComponent(masked)}`, { method: 'DELETE' }),
  apifyKeysReset: () => req<{ ok: true }>('/admin/apify/keys/reset', { method: 'POST' }),
};

export function friendlyError(code: string | undefined): string {
  const map: Record<string, string> = {
    BAD_CREDENTIALS: 'err_bad_credentials',
    EMAIL_TAKEN: 'err_email_taken',
    WEAK_PASSWORD: 'err_weak_password',
    CONSENT_REQUIRED: 'err_consent_required',
    INVALID_EMAIL: 'err_invalid_email',
    SCOOP_LIMIT: 'err_scoop_limit',
    ANALYSIS_LIMIT: 'err_analysis_limit',
    NO_APIFY_KEYS: 'err_no_services',
    NO_NIM_KEYS: 'err_no_services',
    APIFY_POOL_FAILED: 'err_pool_failed',
    APIFY_FAILED: 'err_source_failed',
    APIFY_BAD_JSON: 'err_source_failed',
    AGENT_LIMIT: 'err_agent_limit',
    BRANDKIT_LIMIT: 'err_brandkit_limit',
    NIM_UNAVAILABLE: 'err_generic_load',
    NIM_BAD_JSON: 'err_generic_load',
    NIM_EMPTY: 'err_generic_load',
    HTTP_500: 'err_generic_load',
    HTTP_502: 'err_generic_load',
    HTTP_503: 'err_pool_failed',
    HTTP_504: 'err_generic_load',
    ALL_KEYS_EXHAUSTED: 'err_no_services',
  };
  return map[code ?? ''] ?? 'err_generic';
}
