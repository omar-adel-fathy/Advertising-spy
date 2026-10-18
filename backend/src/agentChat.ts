// The conversational agent: a small tool-using loop (search real ads, read the
// workspace, remember durable facts) on top of NVIDIA NIM. The protocol is plain
// JSON in the model's text reply, so it works on every model in the chain
// (no dependency on native function-calling support).
import { Env } from './env';
import { extractJson, nimGenerate } from './nvidia';
import { cachedRun, actorForPlatform, apifyCacheTtlSec, hasApifyKeys } from './apify';
import { RawItem, normalizeItems, buildInput, focusOnBrand, storeListings } from './routes/spy';
import { incrUsage } from './db';
import { webSearch, readPage } from './web';
import { transcribe, describeVisual, describeFrames, breakdownAd } from './media';

/** One real creative the agent pulled — rendered inline in the chat (paid ad or organic post). */
export interface FoundAd {
  n: number;
  id: string;
  platform: string;
  /** meta = paid Ad Library; tiktok/instagram/youtube = organic posts */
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
  /** every creative file (carousel cards, extra videos/images) */
  media?: { type: 'video' | 'image'; url: string; poster?: string }[];
  avatar?: string;
  link?: string;
  cta?: string;
  /** filled when the agent inspected the creative (frame read + speech-to-text) */
  visual?: string;
  transcript?: string;
  /** why it works, a remake beat sheet and a prompt for AI video/image generators */
  why?: string;
  beats?: string[];
  genPrompt?: string;
}

export interface ChatCtx {
  env: Env;
  userId: string;
  lang: 'ar' | 'en';
  niche: string;
  /** scoops the user may still spend today (each fresh Apify pull costs one) */
  scoopLeft: number;
  workspace: () => Promise<string>;
  found: FoundAd[];
  searched: string[];
  searchError?: string;
  webCalls?: number;
  inspected?: number;
  /** one-line brand context for creative breakdowns */
  brand?: string;
  /** live progress for the UI (what the agent is doing right now) */
  emit?: (e: StepEvent) => void;
  /** pushes freshly found creatives to the UI while the agent keeps working */
  emitAds?: (ads: FoundAd[]) => void;
}

export interface StepEvent {
  id: string;
  text: string;
  state: 'run' | 'ok' | 'fail';
}

export interface HistoryTurn {
  role: 'user' | 'assistant';
  text: string;
}

const MAX_SEARCHES = 3;
const MAX_INSPECT = 2;
const MAX_STEPS = 8;
const MAX_WEB_CALLS = 4;
const PLATFORMS = ['meta', 'tiktok', 'instagram', 'youtube'];

// ------------------------------------------------------------------ memory

/** Best-effort: the table comes from migration 0002 and must never break a chat. */
export async function loadMemory(env: Env, userId: string): Promise<string[]> {
  try {
    const { results } = await env.DB.prepare('SELECT note FROM agent_memory WHERE user_id = ?1 ORDER BY id DESC LIMIT 30')
      .bind(userId)
      .all<{ note: string }>();
    return (results ?? []).map((r) => r.note).reverse();
  } catch {
    return [];
  }
}

export async function saveMemory(env: Env, userId: string, note: string): Promise<boolean> {
  const clean = note.replace(/\s+/g, ' ').trim().slice(0, 300);
  if (clean.length < 4) return false;
  try {
    const dup = await env.DB.prepare('SELECT id FROM agent_memory WHERE user_id = ?1 AND note = ?2').bind(userId, clean).first();
    if (dup) return true;
    await env.DB.prepare('INSERT INTO agent_memory (user_id, note) VALUES (?1, ?2)').bind(userId, clean).run();
    // keep the newest 60 notes
    await env.DB.prepare(
      'DELETE FROM agent_memory WHERE user_id = ?1 AND id NOT IN (SELECT id FROM agent_memory WHERE user_id = ?1 ORDER BY id DESC LIMIT 60)',
    )
      .bind(userId)
      .run();
    return true;
  } catch {
    return false;
  }
}

export async function clearMemory(env: Env, userId: string): Promise<void> {
  try {
    await env.DB.prepare('DELETE FROM agent_memory WHERE user_id = ?1').bind(userId).run();
  } catch {
    /* table missing → nothing to clear */
  }
}

// ------------------------------------------------------------------ tools

const fmt = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}K` : String(n));

/** Pulls a SMALL real sample of ads for a brand/keyword and files it into the workspace. */
export async function searchAds(ctx: ChatCtx, queryRaw: string, platformRaw?: string): Promise<string> {
  const query = String(queryRaw ?? '').trim().slice(0, 60);
  const platform = PLATFORMS.includes(String(platformRaw)) ? String(platformRaw) : 'meta';
  if (query.length < 2) return 'ERROR BAD_QUERY';
  if (ctx.searched.length >= MAX_SEARCHES) return 'ERROR SEARCH_LIMIT — enough searches this turn, answer with what you have.';
  if (ctx.searched.includes(`${platform}:${query.toLowerCase()}`)) return 'ERROR DUPLICATE — already searched.';
  if (ctx.scoopLeft <= 0) {
    ctx.searchError = 'SCOOP_LIMIT';
    return 'ERROR SCOOP_LIMIT — the user hit the daily live-search limit.';
  }
  if (!(await hasApifyKeys(ctx.env))) {
    ctx.searchError = 'NO_APIFY_KEYS';
    return 'ERROR NO_APIFY_KEYS — live ad search is not configured.';
  }
  ctx.searched.push(`${platform}:${query.toLowerCase()}`);

  const run = await cachedRun<RawItem[]>(
    ctx.env,
    actorForPlatform(ctx.env, platform),
    buildInput(ctx.env, platform, query),
    apifyCacheTtlSec(ctx.env, 12),
    platform === 'meta' ? { timeoutSec: 300 } : undefined,
  );
  if (!run.ok || !run.items) {
    ctx.searchError = run.error ?? 'APIFY_FAILED';
    return `ERROR ${ctx.searchError} — the ad source failed${run.lastStatus ? ` (HTTP ${run.lastStatus})` : ''}.`;
  }
  if (run.keyUsedIndex !== -1) {
    await incrUsage(ctx.env, ctx.userId, 'scoop');
    ctx.scoopLeft -= 1;
  }

  const rank = (it: { metrics: { views: number; likes: number }; publishedAt: string }) =>
    platform === 'meta' ? -Date.parse(it.publishedAt) : it.metrics.views + it.metrics.likes; // Meta: oldest running ad = proven winner
  const items = (platform === 'meta' ? focusOnBrand(query, normalizeItems('meta', Array.isArray(run.items) ? run.items : [])) : normalizeItems(platform as 'meta', Array.isArray(run.items) ? run.items : []))
    .sort((a, b) => rank(b) - rank(a))
    .slice(0, 10);
  if (!items.length) return `NO_RESULTS — no ads found for "${query}" on ${platform}.`;

  // filing is a bonus — the answer must not depend on it
  await storeListings(ctx.env, items, ctx.niche, ctx.userId).catch(() => undefined);

  const now = Date.now();
  const ageDays = (iso: string) => {
    const t = Date.parse(iso);
    return Number.isFinite(t) ? Math.max(0, Math.round((now - t) / 86400000)) : -1;
  };
  const fresh: FoundAd[] = [];
  const lines = items.map((it) => {
    const age = ageDays(it.publishedAt);
    const ad: FoundAd = {
      n: ctx.found.length + 1,
      id: it.id,
      platform,
      organic: platform !== 'meta',
      type: it.type,
      author: it.author,
      hook: it.hook,
      caption: (it.caption || '').slice(0, 400),
      thumbnail: it.thumbnail,
      videoUrl: it.videoUrl,
      views: it.metrics.views,
      likes: it.metrics.likes,
      comments: it.metrics.comments,
      url: it.url,
      publishedAt: it.publishedAt,
      ...((it.runningDays ?? (platform === 'meta' && age >= 0 ? age : undefined)) !== undefined ? { runningDays: it.runningDays ?? age } : {}),
      ...(it.media?.length ? { media: it.media.slice(0, 10) } : {}),
      ...(it.avatar ? { avatar: it.avatar } : {}),
      ...(it.link ? { link: it.link } : {}),
      ...(it.cta ? { cta: it.cta } : {}),
    };
    ctx.found.push(ad);
    fresh.push(ad);
    const stats = it.metrics.views || it.metrics.likes ? ` (${fmt(it.metrics.views)} views, ${fmt(it.metrics.likes)} likes)` : '';
    const running = ad.runningDays !== undefined ? ` · running ${ad.runningDays}d` : '';
    return `#${ad.n} [${platform}/${it.type}/${ad.organic ? 'organic' : 'paid-ad'}] ${ad.organic ? 'creator' : 'advertiser'}: ${it.author || '?'}${stats}${running}
   COPY: ${it.hook.slice(0, 220)}${it.url ? `
   URL: ${it.url}` : ''}`;
  });
  ctx.emitAds?.(fresh);
  const videos = items.filter((it) => it.type === 'video').length;
  const ages = items.map((it) => ageDays(it.publishedAt)).filter((d) => d >= 0);
  const longRunning = ages.filter((d) => d >= 30).length;
  const advertisers = [...new Set(items.map((it) => it.author).filter(Boolean))];
  const summary =
    `SUMMARY: ${items.length} ads · ${advertisers.length} advertiser(s) (${advertisers.slice(0, 4).join(', ')}) · ${videos} video / ${items.length - videos} static` +
    (platform === 'meta' && ages.length ? ` · ${longRunning} running 30+ days (an ad kept alive that long is almost certainly profitable) · oldest ${Math.max(...ages)}d` : '');
  return `FOUND ${items.length} real ads for "${query}" on ${platform}:
${lines.join('\n')}
${summary}`;
}

/** Open-web research: search results or the readable text of one page. */
async function webTool(ctx: ChatCtx, tool: 'web_search' | 'read_page', arg: string): Promise<string> {
  ctx.webCalls = (ctx.webCalls ?? 0) + 1;
  if (ctx.webCalls > MAX_WEB_CALLS) return 'ERROR WEB_LIMIT — enough web lookups this turn, answer with what you have.';
  if (tool === 'web_search') {
    const { hits, via } = await webSearch(ctx.env, arg);
    if (!hits.length) return `NO_RESULTS — the web search returned nothing for "${arg}". Try different keywords.`;
    return `WEB RESULTS for "${arg}" (via ${via}):
${hits.map((h, i) => `${i + 1}. ${h.title}
   ${h.url}
   ${h.snippet}`).join('\n')}
Tip: call read_page on the 1-2 most relevant URLs for details.`;
  }
  const text = await readPage(ctx.env, arg);
  return text ? `PAGE ${arg}:
${text}` : `ERROR PAGE_UNREADABLE — could not read ${arg} (blocked, private or empty). Try another result.`;
}

/** Opens one found creative: reads its frame (vision) and transcribes its speech. */
async function inspectAd(ctx: ChatCtx, nRaw: unknown): Promise<string> {
  const n = Number(nRaw);
  const ad = ctx.found.find((a) => a.n === n);
  if (!ad) return `ERROR NO_SUCH_AD — no creative #${String(nRaw)}. Valid numbers: ${ctx.found.map((a) => a.n).join(', ') || 'none (search first)'}.`;
  if (ad.visual || ad.transcript) return `ALREADY_INSPECTED #${n}\nFRAME: ${ad.visual ?? '—'}\nSPEECH: ${ad.transcript ?? '—'}`;
  ctx.inspected = (ctx.inspected ?? 0) + 1;
  if (ctx.inspected > MAX_INSPECT) return 'ERROR INSPECT_LIMIT — enough inspections this turn, answer with what you have.';
  const frames = [ad.thumbnail, ...(ad.media ?? []).map((m) => (m.type === 'image' ? m.url : m.poster ?? ''))].filter(Boolean);
  const [visual, speech] = await Promise.all([
    describeFrames(ctx.env, frames, ctx.lang),
    ad.type === 'video' ? transcribe(ctx.env, ad.videoUrl ?? ad.media?.find((m) => m.type === 'video')?.url) : Promise.resolve(null),
  ]);
  if (visual) ad.visual = visual;
  if (speech?.text) ad.transcript = speech.text.slice(0, 1200);
  if (!visual && !speech) return `ERROR NOT_INSPECTABLE — #${n} has no readable frame or audio (CDN blocked it). Judge it by its copy only.`;
  const br = await breakdownAd(ctx.env, { ...ad, runningDays: ad.runningDays }, ctx.brand ?? '', ctx.lang);
  if (br) Object.assign(ad, br);
  ctx.emitAds?.([ad]);
  return `INSPECTED #${n} (${ad.author || '?'})\nFRAME (what is visible): ${visual ?? 'not readable'}\nSPEECH (transcript): ${speech?.text.slice(0, 1500) ?? (ad.type === 'video' ? 'no audio could be transcribed' : 'static image — no speech')}`;
}

/** The user's own images: read by a vision model so the text-protocol agent can work from what is actually in them. */
async function readUserImages(ctx: ChatCtx, images: string[], message: string): Promise<string> {
  const imgs = images.filter((u) => typeof u === 'string' && u.startsWith('data:image/')).slice(0, 4);
  if (!imgs.length) return '';
  const ar = ctx.lang === 'ar';
  ctx.emit?.({ id: 'imgs', text: ar ? `بشوف ${imgs.length} صورة رفعتها…` : `Looking at your ${imgs.length} image${imgs.length > 1 ? 's' : ''}…`, state: 'run' });
  const out = await Promise.all(
    imgs.map(async (url, i) => {
      const run = await nimGenerate(
        ctx.env,
        [
          {
            role: 'user',
            content: [
              {
                type: 'text',
                text: `A business owner uploaded this picture for their marketing assistant. Their request: "${message.slice(0, 300)}". Describe in ${ar ? 'Arabic' : 'English'}, max 170 words, ONLY what is visible: what the product/place/person/ad is, packaging and logo, every piece of readable text (quote exactly), colors, style/mood, setting, and anything useful for making ads from it. No guessing beyond the image.`,
              },
              { type: 'image_url', image_url: { url } },
            ],
          },
        ],
        { maxTokens: 500, temperature: 0.2, timeoutMs: 45_000 },
      );
      return run.text ? `[image ${i + 1}] ${run.text.trim().slice(0, 1000)}` : `[image ${i + 1}] (could not be read)`;
    }),
  );
  const ok = out.some((x) => !x.endsWith('(could not be read)'));
  ctx.emit?.({ id: 'imgs', text: ar ? (ok ? 'قريت صورك' : 'ما قدرتش أقرا الصور') : ok ? 'Read your images' : 'Could not read the images', state: ok ? 'ok' : 'fail' });
  return out.join('\n');
}

// ------------------------------------------------------------------ chat history

/** Past conversations — the agent's long-term episodic memory (table from migration 0004). */
export async function recallChats(env: Env, userId: string, query: string, limit = 4): Promise<string> {
  try {
    const q = query.trim().slice(0, 60).replace(/[%_]/g, '');
    const like = `%${q}%`;
    type R = { title: string; messages: string; updated_at: string };
    const { results } = q
      ? await env.DB.prepare('SELECT title, messages, updated_at FROM agent_chats WHERE user_id = ?1 AND (title LIKE ?2 OR messages LIKE ?2) ORDER BY updated_at DESC LIMIT ?3').bind(userId, like, limit).all<R>()
      : await env.DB.prepare('SELECT title, messages, updated_at FROM agent_chats WHERE user_id = ?1 ORDER BY updated_at DESC LIMIT ?2').bind(userId, limit).all<R>();
    if (!results?.length) return 'NO_RESULTS — no earlier conversation matches.';
    return results
      .map((r) => {
        let gist = '';
        try {
          const turns = JSON.parse(r.messages) as { role: string; text?: string }[];
          const user = turns.find((t) => t.role === 'user')?.text ?? '';
          const last = [...turns].reverse().find((t) => t.role === 'assistant' && t.text)?.text ?? '';
          gist = `asked: ${user.slice(0, 200)} | answered: ${last.slice(0, 500)}`;
        } catch {
          /* unreadable row → title only */
        }
        return `CHAT "${r.title}" (${r.updated_at.slice(0, 10)}): ${gist}`;
      })
      .join('\n');
  } catch {
    return 'NO_RESULTS — chat history is not available.';
  }
}

async function recentChatsBlock(env: Env, userId: string): Promise<string> {
  try {
    const { results } = await env.DB.prepare('SELECT title, updated_at FROM agent_chats WHERE user_id = ?1 ORDER BY updated_at DESC LIMIT 6')
      .bind(userId)
      .all<{ title: string; updated_at: string }>();
    return results?.length ? results.map((r) => `- ${r.title} (${r.updated_at.slice(0, 10)})`).join('\n') : '(none)';
  } catch {
    return '(none)';
  }
}

// ------------------------------------------------------------------ loop

function chatSystem(lang: 'ar' | 'en'): string {
  return `You are the AdSpyer Agent: a sharp, friendly senior media-buyer / market researcher working INSIDE the user's workspace. You answer like a capable assistant, directly and concretely — never with "go do it yourself".

TOOLS (call one per reply):
- search_ads {"query":"<brand, handle or keyword>","platform":"meta|tiktok|instagram|youtube"} — pulls REAL creatives, numbered #1, #2…: meta = PAID ads from the Meta Ad Library; tiktok / instagram / youtube = ORGANIC posts (what the brand or its creators post for free). The user SEES every creative as an embedded card in the chat (thumbnail, playable video, metrics) — refer to them by number, e.g. "#3".
- inspect_ad {"n":3} — open one found creative: reads its frame with vision (people, product, UI, on-screen text) and transcribes its speech. Use it on the 1-2 most important creatives before judging what they say or show. Max 2 per turn.
- recall_chats {"query":"..."} — search the user's earlier conversations with you (empty query = the latest ones).
- web_search {"query":"..."} — live web search (news, the brand's site, reviews, pricing, funding, competitors). Use specific queries; max 4 web lookups per turn.
- read_page {"url":"https://..."} — read one public page (a search result, the brand's site, an article) as text.
- workspace {} — the user's stored ads, saved hooks and brand.
- remember {"note":"<one durable fact>"} — save a lasting fact about the user's business, audience, offer, competitors or preferences. Use it whenever the user states one. Do not save trivia.

EXPERT LENS (think like a performance marketer with 7-9 figure budgets):
- Read ads through: angle (pain, desire, status, fear, curiosity, proof), awareness stage (unaware→most aware), hook pattern in the first line, format (UGC video / demo / static / carousel), offer & CTA, and LONGEVITY — on Meta an ad running 30+ days is a proven winner; a fresh one is a test.
- Separate what is evident from the ads vs. what you infer. Say "likely" when inferring.
- For a competitor/brand question structure the answer: (1) who they are + positioning, (2) what their ads are doing now (angles, hooks, formats, offers, CTAs — quote real copy), (3) what is working (longevity/engagement) and what is weak, (4) the gap or opening for the user's brand (use MEMORY/BRAND) — ONLY when the researched company sells into the same or an adjacent market; if it is unrelated (e.g. a clothing label vs. a software brand) do NOT force a comparison or invent a fit: skip this part, or give at most one transferable tactic in one line, (5) 2-3 concrete tests to run, each with a ready-to-use hook line — for the user's own product when relevant, otherwise for the researched brand's playbook.
- Be decisive: give a recommendation, not a menu. No filler, no generic advice that would fit any brand.

HOW TO WORK
00. Paid AND organic: for a competitor look at BOTH — search_ads on meta (what they pay to push) and on tiktok or instagram (what they post organically and what gets traction). Say clearly which is which. Organic engagement = what the audience genuinely likes; paid longevity = what converts.
010. After inspect_ad, show the user the TRANSCRIPT (quote the key lines, translated to their language if needed), what is on screen, WHY it is winning, its beat structure, and offer a ready prompt they can paste into an AI video generator (Veo/Sora/Runway/Kling) to remake it for their brand.
01. "Remake / copy / adapt this for us" → after inspecting the best creatives, deliver ready-to-shoot concepts for the user's brand (from BRAND/MEMORY or the site they gave): for each, the hook line, scene-by-scene beats, voiceover, on-screen text and CTA, naming which creative (#n) it remakes. Never remake without grounding it in creatives you actually found.
0. Be efficient: plan the 1-3 lookups that answer the question, run them, then answer. Combine sources — web (who they are, positioning, pricing, reviews, news) + search_ads (what they run right now) + workspace/memory (the user's context). Never repeat a search. Prefer primary sources (the brand's own site) over blogs; cite the URL you used in the answer.
1. Question about a brand, competitor, product or market (e.g. "what is X brand?") → call search_ads FIRST with the brand name. Then answer from the ads found PLUS your own general knowledge, labelled apart: "what its ads show" vs "general knowledge (may be outdated)". If you do not recognise the brand, say so plainly and rely on the ads.
2. If a search returns ERROR or NO_RESULTS, do not give up: try ONE other route (another platform, the brand's exact name, or web_search for "<brand> ads" / "<brand> TikTok"), then answer. Mention the failure in at most one short clause — never as the headline of the answer.
2b. UGC / ad-script / "what should my content look like" requests → deliver 2-3 ready-to-shoot concepts. For EACH: a title, the hook line (first 2 seconds, spoken AND on-screen), a frame-by-frame shot list with timestamps (e.g. "0-2s: close-up of…", "2-5s: screen recording of…"), the voiceover line per frame, on-screen text, and the CTA. Ground every concept in the creatives you found (#n) or the user's product — no generic templates.
3. Never invent metrics, ad copy or quotes. Cite only what the tools returned.
4. Ask a short clarifying question only when the request is truly ambiguous; otherwise act.
5a. IMAGES the user attached (their product, logo, shop, packaging, an existing ad, a competitor screenshot) appear under ATTACHED IMAGES. Base your work on them: name what you see, then make what was asked (ad concepts, scripts, captions, AI image/video generator prompts) using the exact product, colors, text and style visible in them. Save durable brand facts you see (product, colors, style) with remember.
5. Use MEMORY (below) and the conversation so far; do not ask for things you already know.
6. Final answers: short paragraphs and "- " bullets, plain text, no JSON, no markdown headings, no tables. Bold nothing. Write in ONE language only — never mix in words from other languages or scripts (no Chinese, Russian, French, etc.); brand names, product names and quoted ad copy may stay as they are.
${lang === 'ar' ? 'LANGUAGE: reply in natural Egyptian Arabic (this includes the "thought").' : 'LANGUAGE: reply in clear, natural English (this includes the "thought"), even if earlier messages or the interface were Arabic.'}

PROTOCOL — reply with ONLY one JSON object, nothing else. Add a "thought": ONE short sentence (in the user's language) saying what you are about to do and why — the user sees it live.
{"thought":"...","tool":"search_ads","args":{"query":"...","platform":"meta"}}
{"thought":"...","tool":"web_search","args":{"query":"..."}}
{"thought":"...","tool":"read_page","args":{"url":"https://..."}}
{"thought":"...","tool":"inspect_ad","args":{"n":1}}
{"thought":"...","tool":"recall_chats","args":{"query":"..."}}
{"thought":"...","tool":"workspace","args":{}}
{"thought":"...","tool":"remember","args":{"note":"..."}}
{"answer":"your final reply to the user"}`;
}

type Msg = { role: 'system' | 'user' | 'assistant'; content: string };

/** Answer in the language the user actually typed — the interface language only breaks ties. */
export function replyLang(message: string, uiLang: 'ar' | 'en'): 'ar' | 'en' {
  const arabic = (message.match(/[\u0600-\u06FF]/g) ?? []).length;
  const latin = (message.match(/[A-Za-z]/g) ?? []).length;
  if (arabic + latin < 4) return uiLang;
  return arabic >= latin ? 'ar' : 'en';
}

export interface ChatResult {
  text: string;
  judgedBy: 'nvidia_ai' | 'heuristic';
  aiError?: string;
}

export async function runChatAgent(
  ctx: ChatCtx,
  p: { message: string; history: HistoryTurn[]; memory: string[]; brandBlock: string; attachText: string; queries: string[]; images?: string[] },
): Promise<ChatResult> {
  const recent = await recentChatsBlock(ctx.env, ctx.userId);
  const seen = await readUserImages(ctx, p.images ?? [], p.message);
  const msgs: Msg[] = [
    { role: 'system', content: chatSystem(replyLang(p.message, ctx.lang)) },
    ...p.history.slice(-10).map((h) => ({ role: h.role, content: h.text.slice(0, 1500) })),
    {
      role: 'user',
      content: `MEMORY:\n${p.memory.length ? p.memory.map((m) => `- ${m}`).join('\n') : '(empty)'}\nEARLIER CHATS (use recall_chats for details):\n${recent}\nBRAND: ${p.brandBlock}\n${p.attachText ? `FILES:\n${p.attachText.slice(0, 6000)}\n` : ''}${seen ? `ATTACHED IMAGES (the user's own pictures, read by vision — treat as ground truth):\n${seen}\n` : ''}\nMESSAGE: ${p.message}`,
    },
  ];

  let aiError: string | undefined;
  for (let step = 0; step < MAX_STEPS; step++) {
    ctx.emit?.({ id: `think${step}`, text: ctx.lang === 'ar' ? 'بفكر…' : 'Thinking…', state: 'run' });
    const run = await nimGenerate(ctx.env, msgs, { maxTokens: 2200, temperature: 0.5 });
    ctx.emit?.({ id: `think${step}`, text: ctx.lang === 'ar' ? 'بفكر…' : 'Thinking…', state: run.text ? 'ok' : 'fail' });
    if (!run.text) {
      aiError = run.error ?? 'NIM_EMPTY';
      break;
    }
    const parsed = parseTurn(run.text);
    if (parsed?.tool && step < MAX_STEPS - 1) {
      const ar = ctx.lang === 'ar';
      const thought = typeof (parsed as { thought?: unknown }).thought === 'string' ? String((parsed as { thought?: string }).thought).slice(0, 220) : '';
      if (thought) ctx.emit?.({ id: `thought${step}`, text: thought, state: 'ok' });
      const label =
        parsed.tool === 'web_search'
          ? ar ? `بدوّر على الويب: «${String(parsed.args?.query ?? '')}»` : `Searching the web: “${String(parsed.args?.query ?? '')}”`
          : parsed.tool === 'read_page'
            ? ar ? `بقرا الصفحة: ${String(parsed.args?.url ?? '').replace(/^https?:\/\//, '').slice(0, 60)}` : `Reading: ${String(parsed.args?.url ?? '').replace(/^https?:\/\//, '').slice(0, 60)}`
            : parsed.tool === 'search_ads'
          ? ar ? `بدوّر على إعلانات حقيقية لـ «${String(parsed.args?.query ?? '')}» (${String(parsed.args?.platform || 'meta')})` : `Searching real ads for “${String(parsed.args?.query ?? '')}” (${String(parsed.args?.platform || 'meta')})`
          : parsed.tool === 'inspect_ad'
            ? ar ? `بفتح الإعلان #${String(parsed.args?.n ?? '')} وبقرا الفريم والصوت` : `Opening creative #${String(parsed.args?.n ?? '')} — reading frame and speech`
            : parsed.tool === 'recall_chats'
              ? ar ? 'برجع لمحادثاتنا القديمة' : 'Checking our earlier chats'
          : parsed.tool === 'workspace'
            ? ar ? 'بقرا مساحتك والهوكات المحفوظة' : 'Reading your workspace and saved hooks'
            : ar ? 'بحفظ ده في الذاكرة' : 'Saving that to memory';
      ctx.emit?.({ id: `tool${step}`, text: label, state: 'run' });
      let result: string;
      if (parsed.tool === 'search_ads') result = await searchAds(ctx, String(parsed.args?.query ?? ''), String(parsed.args?.platform ?? ''));
      else if (parsed.tool === 'web_search') result = await webTool(ctx, 'web_search', String(parsed.args?.query ?? '').trim());
      else if (parsed.tool === 'read_page') result = await webTool(ctx, 'read_page', String(parsed.args?.url ?? '').trim());
      else if (parsed.tool === 'inspect_ad') result = await inspectAd(ctx, parsed.args?.n);
      else if (parsed.tool === 'recall_chats') result = await recallChats(ctx.env, ctx.userId, String(parsed.args?.query ?? ''));
      else if (parsed.tool === 'workspace') result = await ctx.workspace();
      else if (parsed.tool === 'remember') result = (await saveMemory(ctx.env, ctx.userId, String(parsed.args?.note ?? ''))) ? 'SAVED' : 'NOT_SAVED';
      else result = `ERROR unknown tool "${parsed.tool}"`;
      const failed = /^(ERROR|NOT_SAVED|NO_RESULTS)/.test(result);
      const webN = /^WEB RESULTS/.test(result) ? result.split('\n').filter((l) => /^\d+\. /.test(l)).length : 0;
      const found = /^FOUND (\d+)/.exec(result)?.[1];
      ctx.emit?.({
        id: `tool${step}`,
        text: found ? (ar ? `${label} — لقيت ${found} إعلان` : `${label} — found ${found} ads`) : webN ? (ar ? `${label} — ${webN} نتيجة` : `${label} — ${webN} results`) : failed ? `${label} — ${result.split('\n')[0].slice(0, 100)}` : label,
        state: failed ? 'fail' : 'ok',
      });
      msgs.push({ role: 'assistant', content: run.text.slice(0, 1500) });
      msgs.push({ role: 'user', content: `TOOL_RESULT ${parsed.tool}:\n${result.slice(0, 6000)}\n\nNow call another tool if truly needed, otherwise reply with {"answer":"..."}.` });
      continue;
    }
    // never show the protocol to the user: no parsable answer and the text looks like JSON → ask again
    const answer = (parsed?.answer ?? (parsed || looksLikeProtocol(run.text) ? '' : run.text)).toString().trim();
    if (answer) return { text: answer.slice(0, 3500), judgedBy: 'nvidia_ai' };
    // JSON without an answer on the last step → force a final answer once
    msgs.push({ role: 'assistant', content: run.text.slice(0, 1500) });
    msgs.push({ role: 'user', content: 'Reply now with {"answer":"..."} using what you have.' });
  }
  return { ...(await fallbackAnswer(ctx, p.queries)), aiError };
}

type Turn = { tool?: string; args?: Record<string, unknown>; answer?: string; thought?: string };

/** Models sometimes break the one-JSON-object protocol (two objects glued together,
 * a stray quote, prose around it). Recover the tool call / answer instead of
 * dumping raw JSON into the chat. */
export function parseTurn(raw: string): Turn | null {
  const whole = extractJson<Turn>(raw);
  if (whole && (whole.tool || whole.answer)) return whole;
  const merged: Turn = { ...(whole ?? {}) };
  // every balanced {...} candidate, string-aware
  const text = raw.replace(/```json/gi, '```').replace(/```/g, '');
  for (let i = 0; i < text.length; i++) {
    if (text[i] !== '{') continue;
    let depth = 0;
    let inStr = false;
    for (let j = i; j < text.length; j++) {
      const ch = text[j];
      if (inStr) {
        if (ch === '\\') j++;
        else if (ch === '"') inStr = false;
      } else if (ch === '"') inStr = true;
      else if (ch === '{') depth++;
      else if (ch === '}' && --depth === 0) {
        try {
          const obj = JSON.parse(text.slice(i, j + 1)) as Turn;
          if (obj && typeof obj === 'object') Object.assign(merged, obj);
          i = j;
        } catch {
          /* not an object — keep scanning */
        }
        break;
      }
    }
  }
  if (!merged.answer) {
    const m = /"answer"\s*:\s*"((?:[^"\\]|\\.)*)"/s.exec(text);
    if (m) {
      try {
        merged.answer = JSON.parse(`"${m[1]}"`) as string;
      } catch {
        merged.answer = m[1].replace(/\\n/g, '\n').replace(/\\"/g, '"');
      }
    }
  }
  return merged.tool || merged.answer ? merged : whole;
}

function looksLikeProtocol(text: string): boolean {
  const t = text.trim();
  return t.startsWith('{') || /"(thought|answer|tool)"\s*:/.test(t);
}

// ------------------------------------------------------------------ no-AI fallback

/** AI engine unavailable: still do the REAL work (live ad search) and report it plainly. */
async function fallbackAnswer(ctx: ChatCtx, queries: string[]): Promise<{ text: string; judgedBy: 'heuristic' }> {
  const ar = ctx.lang === 'ar';
  if (!ctx.found.length && queries[0] && !ctx.searched.length) await searchAds(ctx, queries[0], 'meta');
  const top = [...ctx.found].sort((a, b) => b.views + b.likes - (a.views + a.likes)).slice(0, 5);
  const name = queries[0] ?? '';

  if (top.length) {
    const advertisers = [...new Set(top.map((a) => a.author).filter(Boolean))].slice(0, 3).join(ar ? '، ' : ', ');
    const list = top
      .map((a, i) => `${i + 1}. ${a.author ? `${a.author}: ` : ''}“${a.hook.slice(0, 120)}”${a.url ? ` — ${a.url}` : ''}`)
      .join('\n');
    return {
      judgedBy: 'heuristic',
      text: ar
        ? `محرك الـ AI مش متاح دلوقتي، بس سحبت إعلانات حقيقية${name ? ` عن «${name}»` : ''} (${ctx.found.length} إعلان${advertisers ? ` من ${advertisers}` : ''}):\n${list}\n\nجرب تسألني تاني بعد شوية وأحللهالك.`
        : `The AI engine is unavailable right now, but I pulled real ads${name ? ` for “${name}”` : ''} (${ctx.found.length} ads${advertisers ? ` from ${advertisers}` : ''}):\n${list}\n\nAsk again in a moment and I will analyse them.`,
    };
  }
  const reason = ctx.searchError;
  const why =
    reason === 'NO_APIFY_KEYS'
      ? ar ? 'البحث الحي مش متظبط (مفيش مفاتيح Apify).' : 'live ad search is not configured (no Apify keys).'
      : reason === 'SCOOP_LIMIT'
        ? ar ? 'خلصت حد البحث الحي النهارده.' : 'you used today’s live-search limit.'
        : reason
          ? ar ? `مصدر الإعلانات فشل (${reason}) — راجع مفاتيح Apify في الأدمن.` : `the ad source failed (${reason}) — check the Apify keys in Admin.`
          : ar ? 'ما لقيتش اسم براند واضح أبحث عنه.' : 'I could not find a clear brand name to search.';
  return {
    judgedBy: 'heuristic',
    text: ar
      ? `محرك الـ AI مش متاح دلوقتي، وكمان ${why} اكتب اسم البراند بالإنجليزي وجرب تاني.`
      : `The AI engine is unavailable right now, and ${why} Type the brand name and try again.`,
  };
}
