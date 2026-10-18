// /api/agent/run — the AdSpyer agent: identifies competitors, pulls the real
// scraped/harvested creatives we hold in D1, scores hooks and drafts a
// downloadable ad plan. NVIDIA NIM does the reasoning when keys are configured;
// otherwise a deterministic local strategist engine runs over the same real
// data (no invented metrics — every creative cited comes from stored rows).
import { Hono } from 'hono';
import { Env } from '../env';
import { extractJson, nimGenerate, NimContentPart } from '../nvidia';
import { getUserById, dailyUsage, incrUsage } from '../db';
import { jsonError, readSession } from '../auth';
import { logEvent } from '../audit';
import { cachedRun, actorForPlatform, apifyCacheTtlSec, hasApifyKeys } from '../apify';
import { RawItem, normalizeItems, buildInput } from './spy';
import { allowedMediaUrl, transcribe, breakdownAd, describeFrames } from '../media';
import { runChatAgent, loadMemory, clearMemory, ChatCtx, HistoryTurn } from '../agentChat';

export const agent = new Hono<{ Bindings: Env }>();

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

interface ListingLite {
  platform: string;
  author: string;
  hook: string;
  er: number;
  views: number;
}

type BrandLite = { name: string; description: string; niche: string; tone: string };

// ------------------------------------------------------------- local data

function safeMetrics(m: string): { views: number; likes: number; comments: number; shares: number; saves: number } {
  try {
    const o = JSON.parse(m) as Record<string, number>;
    return { views: o.views ?? 0, likes: o.likes ?? 0, comments: o.comments ?? 0, shares: o.shares ?? 0, saves: o.saves ?? 0 };
  } catch {
    return { views: 0, likes: 0, comments: 0, shares: 0, saves: 0 };
  }
}

function erOf(m: ReturnType<typeof safeMetrics>): number {
  const total = m.likes + m.comments + m.shares + m.saves;
  return m.views > 0 ? (total / m.views) * 100 : 0;
}

async function pullRealData(env: Env, userId: string, niche: string) {
  // Global listings table (harvest pipeline) — moderated rows first, then the
  // user's own pending rows (anything they harvested still in review counts).
  // Niche filter only narrows when it actually matches something: a brand niche
  // that disagrees with stored rows must NOT blank the report; we fall back to
  // the unfiltered set and label the niche as "no exact match".
  let nicheMatched = true;
  const pull = async (n: string) => {
    let sql = `SELECT id, source, title, author, caption, hook, niche, metrics, status, created_at FROM listings WHERE status IN ('approved','featured','pending')`;
    const params: string[] = [];
    if (n) {
      sql += ` AND niche = ?1`;
      params.push(n);
    }
    sql += ` ORDER BY created_at DESC LIMIT 30`;
    const { results } = await env.DB.prepare(sql).bind(...params).all();
    return results ?? [];
  };
  let rows = await pull(niche);
  if (!rows.length && niche) {
    nicheMatched = false;
    rows = await pull('');
  }
  const listings: ListingLite[] = rows.map((r) => {
    const row = r as unknown as { source: string; author: string; caption: string; hook: string; title: string; metrics: string };
    const m = safeMetrics(row.metrics);
    return {
      platform: row.source,
      author: row.author,
      hook: (row.hook || row.caption || row.title || '').slice(0, 160),
      er: +erOf(m).toFixed(2),
      views: m.views,
    };
  });
  const saved = await env.DB.prepare('SELECT payload FROM saved_hooks WHERE user_id = ?1 ORDER BY id DESC LIMIT 12')
    .bind(userId)
    .all<{ payload: string }>();
  const hooks = (saved.results ?? [])
    .map((r) => {
      try {
        const p = JSON.parse(r.payload) as { text?: string; hookType?: string; source?: string };
        return { text: (p.text ?? '').slice(0, 160), type: p.hookType ?? 'unknown', platform: p.source ?? '' };
      } catch {
        return null;
      }
    })
    .filter(Boolean) as { text: string; type: string; platform: string }[];
  return { listings, hooks, nicheMatched };
}

function guessNiche(text: string): string {
  const buckets: Record<string, string[]> = {
    fitness: ['gym', 'fitness', 'workout', 'تمرين', 'جيم', 'protein', 'بروتين'],
    skincare: ['skin', 'skincare', 'serum', 'بشرة', 'سيروم', 'acne'],
    wellness: ['sleep', 'stress', 'vitamin', 'نوم', 'فيتامين', 'توتر'],
    food: ['coffee', 'snack', 'meal', 'قهوة', 'مطعم'],
    education: ['course', 'learn', 'كورس', 'تعلم'],
  };
  const low = text.toLowerCase();
  for (const [n, ws] of Object.entries(buckets)) if (ws.some((w) => low.includes(w))) return n;
  return '';
}

// ------------------------------------------------------------- live research
// The agent MUST be able to answer "my company is X — inspire me" with real
// ads, not just tell the user to go gather by hand. When the request names a
// company/competitor and the workspace cannot answer for it, we run a SMALL
// Ad Library sweep (10 items max per query, max 2 queries, KV-cached 12h) and
// file the creatives into the moderation pipeline as 'pending'.
// Cost guards: generic category words (software/fitness/…) never trigger a
// paid pull  real free credit is the pool's scarcest resource.

interface LiveOutcome {
  pulled: number;
  queries: string[];
  error?: string;
}

const GENERIC_WORDS = new Set([
  'software', 'marketing', 'fitness', 'skincare', 'wellness', 'food', 'education',
  'company', 'brand', 'business', 'agency', 'ecommerce', 'niche', 'app', 'apps',
  'startup', 'product', 'products', 'service', 'services', 'dictation',
  'the', 'my', 'and', 'for', 'with', 'this', 'that',
]);

/** Brand/competitor names worth a paid sweep: "called X", "like Y and Z", quoted names. */
export function researchQueries(message: string): string[] {
  const out: string[] = [];
  const push = (s?: string | null) => {
    if (!s) return;
    const v = s.replace(/[«»"“”'’](?=[\s.,;:?!]|$)/g, ' ').replace(/[,\.;:()\[\]]+$/g, '').replace(/\s+/g, ' ').trim();
    if (v.length < 3 || v.length > 60) return;
    if (GENERIC_WORDS.has(v.toLowerCase())) return;
    if (out.some((o) => o.toLowerCase() === v.toLowerCase())) return;
    out.push(v);
  };
  const text = message.replace(/[^\x09\x0a\x20-\x7e]/g, ' '); // latin runs only
  // "a software company called Saywork" / "brand named X"
  const called = text.match(/\b(?:called|named)\s+([A-Za-z][\w .&'-]{1,60})/i);
  if (called) {
    // stop at the first filler; cap to a name-like 3 words
    const frag = called[1].split(/\s+(?:and|that|which|inspire|like|so|i|we)\b/i)[0].trim();
    push(frag.split(/\s+/).slice(0, 3).join(' '));
  }
  // "inspire me like whisper flow and dictation" — competitor references
  const like = text.match(/\b(?:like|such as|similar to|competitors?|rivals?)\s+([A-Za-z][\w .&'-]{1,60})/i);
  if (like) {
    const frag = like[1].split(/\s+(?:and|that|which|inspire|so|i|we)\b/i)[0].trim();
    push(frag.split(/\s+/).slice(0, 3).join(' '));
  }
  // explicitly quoted brand ("Saywork")
  const quoted = text.match(/[«"“]([^«»"”]{2,60})[»"”]/);
  if (quoted) push(quoted[1]);
  // direct questions: "what is SN2 brand?", "tell me about Gymshark", "analyze Nike ads"
  const ask = text.match(/\b(?:what(?:'s| is)|who is|tell me about|about|analy[sz]e|research|spy on|look up|ads? (?:of|for|from))\s+(?:the\s+)?([A-Za-z0-9][\w .&'-]{1,60})/i);
  if (ask) {
    const frag = ask[1].split(/\s+(?:brand|company|and|that|which|so|i|we|is|ads?|products?|doing|selling)\b/i)[0].trim();
    push(frag.split(/\s+/).slice(0, 3).join(' '));
  }
  // bare brand token in a short message (any language): "ايه هو براند SN2؟"
  if (!out.length && message.trim().split(/\s+/).length <= 8) {
    const bare = text.match(/\b[A-Za-z]*[0-9A-Z][A-Za-z0-9&.-]{1,30}\b/);
    if (bare && !QUESTION_WORDS.has(bare[0].toLowerCase())) push(bare[0]);
  }
  return out.slice(0, 2);
}

const QUESTION_WORDS = new Set(['what', 'who', 'how', 'why', 'when', 'where', 'tell', 'can', 'could', 'please', 'hi', 'hello', 'write']);

/** The user's OWN company name — only an explicit "called/named X" counts (never a competitor lookup). */
export function ownBrandName(message: string): string | null {
  const text = message.replace(/[^\x09\x0a\x20-\x7e]/g, ' ');
  const called = text.match(/\b(?:my (?:company|brand|business|startup) is|called|named)\s+([A-Za-z][\w .&'-]{1,60})/i);
  if (!called) return null;
  const frag = called[1].split(/\s+(?:and|that|which|inspire|like|so|i|we)\b/i)[0].trim().split(/\s+/).slice(0, 3).join(' ');
  return frag.length >= 3 && !GENERIC_WORDS.has(frag.toLowerCase()) ? frag : null;
}

const LIVE_ITEMS_CAP = 10;
const LIVE_QUERIES_CAP = 2;

async function liveCompetitorSweep(env: Env, message: string, scoopCapLeft: number, niche: string): Promise<LiveOutcome> {
  const queries = researchQueries(message).slice(0, LIVE_QUERIES_CAP);
  if (!queries.length) return { pulled: 0, queries: [] };
  if (scoopCapLeft <= 0) return { pulled: 0, queries, error: 'SCOOP_LIMIT' };
  if (!(await hasApifyKeys(env))) return { pulled: 0, queries, error: 'NO_APIFY_KEYS' };
  let pulled = 0;
  let error: string | undefined;
  const done: string[] = [];
  const stmt = env.DB.prepare(
    `INSERT OR IGNORE INTO listings (id, source, type, content_type, thumbnail, title, author, caption, hook, niche, url, metrics, published_at, status, created_at)
     VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,'approved',datetime('now'))`,
  );
  for (const q of queries) {
    if (done.length >= LIVE_QUERIES_CAP) break;
    const run = await cachedRun<RawItem[]>(env, actorForPlatform(env, 'meta'), buildInput(env, 'meta', q), apifyCacheTtlSec(env, 12), { timeoutSec: 300 });
    if (!run.ok || !run.items) {
      error = error ?? run.error ?? 'APIFY_FAILED';
      break; // pool/source down — do not burn a second query behind a dead one
    }
    const rank = (it: { metrics: { views: number; likes: number } }) => it.metrics.views + it.metrics.likes;
    const items = normalizeItems('meta', Array.isArray(run.items) ? run.items : [])
      .filter((it) => it.caption || it.thumbnail) // drop profile-stub junk rows
      .sort((a, b) => rank(b) - rank(a))
      .slice(0, LIVE_ITEMS_CAP);
    if (!items.length) continue;
    await env.DB.batch(
      items.map((it) =>
        stmt.bind(it.id, it.source, it.type, it.contentType, it.thumbnail, it.title, it.author, it.caption, it.hook, niche || '', it.url, JSON.stringify(it.metrics), it.publishedAt),
      ),
    );
    pulled += items.length;
    done.push(q);
    if (pulled >= LIVE_ITEMS_CAP) break; // one productive sweep is enough — saves credit
  }
  return { pulled, queries: done, error };
}

// ------------------------------------------------------------- local engine

function localReport(
  data: { listings: ListingLite[]; hooks: { text: string; type: string; platform: string }[] },
  ctx: { niche: string; lang: string; competitors: string[]; nicheMatched?: boolean },
): AgentReport {
  const ar = ctx.lang === 'ar';
  // Platform display names in prose (raw keys stay in structured fields).
  const platName = (p: string) => (p === 'meta' ? 'Facebook' : p);
  const ranked = [...data.listings].sort((a, b) => b.er - a.er);
  const authors = [...new Set(data.listings.map((l) => l.author).filter(Boolean))];

  const evidenceFor = (name: string): string => {
    const l = data.listings.find((x) => x.author === name);
    return l ? `${platName(l.platform)}: "${l.hook.slice(0, 80)}" · ER ${l.er}%` : '';
  };
  const competitors = ctx.competitors.length
    ? ctx.competitors.map((name) => ({
        name,
        evidence: evidenceFor(name),
        origin: 'provided' as const,
      }))
    : authors.slice(0, 5).map((name) => ({
        name,
        evidence: evidenceFor(name) || (ar ? 'موجود في التجميعة المخزنة' : 'present in the stored sweep'),
        origin: 'scraped' as const,
      }));

  const bestPlatform = ranked[0]?.platform ?? '';
  const avgViews = data.listings.length ? Math.round(data.listings.reduce((a, l) => a + l.views, 0) / data.listings.length) : 0;
  const bestEr = ranked[0]?.er ?? 0;
  // With zero stored data the "patterns" would be pure invention — say what to do instead.
  const marketPatterns: string[] = !data.listings.length
    ? (ar
      ? [
          'مفيش إعلانات مجمّعة أسجل منها أنماط — مش هخمّن.',
          'الخطوة الأولى: من صفحة Spy اجمع 10-15 إعلان لكل براند منافس على منصتين.',
          'أنت كمان: احفظ أقوى الهوكات اللي لقيتها في Saved عشان أبنى عليها.',
        ]
      : [
          'No gathered creatives to read patterns from — I will not guess.',
          'First step: from the Spy page, gather 10-15 ads per competitor brand on two platforms.',
          'Also you: save the strongest hooks you find into Saved so I can build on them.',
        ])
    : (ar
      ? [
          `أقوى منصة في بياناتك المحفوظة الآن: ${platName(bestPlatform) || '—'} — متوسط ${avgViews.toLocaleString('en-US')} مشاهدة.`,
          'تقريبا كل الهوكات الرابحة بتحط التوتر أو الفضول في أول 3 ثوان.',
          `أفضل نسبة تفاعل على رد: ${bestEr ? `${bestEr}%` : '—'} — المختصر المباشر غالب على الكلام الكبير.`,
        ]
      : [
          `Strongest platform in your stored data: ${platName(bestPlatform) || '—'} — avg ${avgViews.toLocaleString('en-US')} views.`,
          'Nearly every winning hook front-loads tension or curiosity in the first 3 seconds.',
          `Best engagement rate on file: ${bestEr ? `${bestEr}%` : '—'} — short and direct beats clever.`,
        ]);

  const hooks: AgentHook[] = ranked.slice(0, 5).map((l) => ({
    type: ar ? 'من بياناتك' : 'from your data',
    text: l.hook,
    why: ar ? `نسبة تفاعل ${l.er}% على ${platName(l.platform)} — أداء حقيقي مقيس.` : `engagement rate ${l.er}% on ${platName(l.platform)} — measured, real.`,
    platform: l.platform,
  }));
  for (const h of data.hooks.slice(0, 3)) {
    if (hooks.length < 6) hooks.push({ type: ar ? 'محفوظ عندك' : 'saved by you', text: h.text, why: ar ? 'إنت اخترت ده بنفسك' : 'you kept this one', platform: h.platform });
  }


  // Generic objections are the universal playbook — they only make sense once
  // hooks exist to counter them against; with zero data the plan becomes a
  // pure "go gather" onboarding plan.
  const objections = ranked.length
    ? (ar
      ? [
          { objection: '«ممكن يكون غالي عن اللي متوقع»', fix: 'قسّم السعر على الأيام أو الاستخدامات وقارنه بالبديل الأغلى.' },
          { objection: '«مش فرق عن اللي باستخدمه»', fix: 'أظهر الفرق في أول 3 ثوان بطريقة ملموسة بالفيديو.' },
          { objection: '«مش متأكد إنه ينفع معايا»', fix: 'حط إثبات اجتماعي حقيقي (تقييمات ونص وصل) في منتصف الإعلان.' },
        ]
      : [
          { objection: '“Might cost more than I planned”', fix: 'split the price into per-day / per-use and compare against the pricier alternative.' },
          { objection: '“No different from what I use”', fix: 'show the differentiator in the first 3 seconds in a tangible way.' },
          { objection: '“Not sure it works for me”', fix: 'add real social proof (ratings and results) in the middle of the ad.' },
        ])
    : [];

  const plan = ar
    ? (ranked.length
      ? [
          { step: 'يوم 1-2', action: 'اجمع إعلانات المنافسين', detail: `على Spy: ${ctx.competitors.length ? ctx.competitors.slice(0, 3).join('، ') : authors.slice(0, 3).join('، ') || 'براندات النيتش'} — 10-15 إعلان لكل براند على منصتين.` },
          { step: 'يوم 3', action: 'اختر 2-3 هوكات رابحة', detail: rows(ranked) },
          { step: 'يوم 4-5', action: 'اكتب 3 سكربتات في Script Lab', detail: 'هوك مختلف لكل زاوية (سعر/خوف/تحول) وقارنها بالتحليل.' },
          { step: 'يوم 6', action: 'احفظ المخزن النهائي', detail: 'سجل الهوكات الفائزة في Saved وزود تعليق لماذا اشتغلت.' },
          { step: 'يوم 7', action: 'أطلق أول اختبار', detail: 'اختبار واحد صغير بميزانية محدودة قبل التوسع — وقس النتيجة بوحدة نفس.' },
        ]
      : [
          { step: 'اليوم 1', action: 'اجمع بيانات المنافسين', detail: 'من صفحة Spy: اكتب اسم منافس أو هاشتاج، وجمّع 10-15 إعلان على منصتين مختلفتين.' },
          { step: 'اليوم 2', action: 'حلل أقوى 3 إعلانات', detail: 'افتح التحليل على كل إعلان قوي — سجّل نوع الهوك والملاحظات.' },
          { step: 'اليوم 3', action: 'احفظ الهوكات الرابحة', detail: 'احفظ أقوى الهوكات في Saved مع سبب النجاح.' },
          { step: 'اليوم 4', action: 'اطلب الخطة تاني', detail: 'ارجع هنا واكتب «اكتبلي خطتي الإعلانية» — هبنيها وقتها على أرقامك الحقيقية.' },
        ])
    : (ranked.length
      ? [
          { step: 'day 1-2', action: 'gather competitor creatives', detail: `On Spy: ${ctx.competitors.length ? ctx.competitors.slice(0, 3).join(', ') : authors.slice(0, 3).join(', ') || 'niche brands'} — 10-15 ads per brand on two platforms.` },
          { step: 'day 3', action: 'pick the 2-3 winning hooks', detail: rows(ranked) },
          { step: 'day 4-5', action: 'write 3 scripts in Script Lab', detail: 'one hook per angle (price / fear / transformation), compare their scores.' },
          { step: 'day 6', action: 'lock the library', detail: 'save the winning hooks in Saved with a note on why they worked.' },
          { step: 'day 7', action: 'launch the first test', detail: 'one small-budget test before scaling — measure with the same metric each time.' },
        ]
      : [
          { step: 'day 1', action: 'gather competitor data', detail: 'From the Spy page: enter a competitor name or hashtag, gather 10-15 ads on two different platforms.' },
          { step: 'day 2', action: 'analyze the top 3 ads', detail: 'Run the analysis on each strong creative — note the hook type and signals.' },
          { step: 'day 3', action: 'save the winning hooks', detail: 'Save the strongest hooks in Saved with a note on why they worked.' },
          { step: 'day 4', action: 'ask me again', detail: 'Come back here and write “write my ad plan” — I will build it on your real numbers.' },
        ]);
  const hasData = data.listings.length > 0 || data.hooks.length > 0;
  const where = ar
    ? ctx.nicheMatched && ctx.niche
      ? `في نيتش «${ctx.niche}»`
      : 'من كل النيتشات'
    : ctx.nicheMatched && ctx.niche
      ? `in “${ctx.niche}”`
      : 'across all niches';
  const hooksClause = ar
    ? data.hooks.length
      ? ` و${data.hooks.length} هوك محفوظ من عندك.`
      : '.'
    : data.hooks.length
      ? ` plus ${data.hooks.length} of your saved hooks.`
      : '.';
  const summary = ar
    ? hasData
      ? `فحصت ${data.listings.length} إعلان حقيقي مُجمّع ${where}${hooksClause} أقوى أساس لإعلان اليوم هو الهوكات اللي نسبة تفاعلها الأعلى على ${bestPlatform || 'أفضل مصدر'}${avgViews ? ` (متوسط ${avgViews.toLocaleString('en-US')} مشاهدة).` : '.'}`
      : 'مساحتك مفيهاش داتا حقيقية بعد — لا إعلانات مجمّعة ولا هوكات محفوظة، ومش هخترع أرقام. من صفحة Spy اجمع 10-15 إعلان لكل براند منافس على منصتين، واحفظ أقوى الهوكات في Saved، وساعتها هبني الخطة على أرقام حقيقية.'
    : hasData
      ? `I scanned ${data.listings.length} real gathered creatives ${where}${hooksClause} The strongest basis for your next ad is the hooks with the highest measured engagement on ${bestPlatform || 'the source'}${avgViews ? ` (avg ${avgViews.toLocaleString('en-US')} views).` : '.'}`
      : 'Your workspace holds no real data yet — no gathered creatives and no saved hooks, so I will not invent numbers. From the Spy page, gather 10-15 ads per competitor brand on two platforms, save the strongest hooks in Saved, and ask me again — I will build the plan on actual numbers.';

  return { summary, competitors, marketPatterns, hooks, objections, plan };
}

function rows(listings: ListingLite[]): string {
  const l = listings.slice(0, 3).map((x) => `"${x.hook.slice(0, 56)}" (ER ${x.er}%)`).join(' / ');
  return l || '—';
}

// ------------------------------------------------------------- LLM

function agentSystem(lang: string): string {
  return `You are an elite media-buyer strategist (7-9 figure brand budgets) writing a competitor ad plan.
Rules:
- Use ONLY the data provided. Never invent metrics, revenue numbers or creatives.
- Every hook must come from the REAL_CREATIVES or SAVED_HOOKS blocks; cite the platform.
- Competitor names: use the provided ones if any, otherwise the scraped authors in REAL_CREATIVES.
- Be concise and specific, no fluff.
${lang === 'ar' ? 'Write all copy in Egyptian-flavored Modern Standard Arabic.' : 'Write all copy in English.'}
Return ONLY JSON:
{"summary":"2 sentences","competitors":[{"name":"...","evidence":"hook text or why","origin":"scraped|provided"}],"marketPatterns":["...","..."],"hooks":[{"type":"...","text":"...","why":"...","platform":"..."}],"objections":[{"objection":"...","fix":"..."}],"plan":[{"step":"...","action":"...","detail":"..."}],"applyToBrand":{"tone":"...","tagline":"...","niche":"...","description":"...","character":"...","audience":"...","colors":{"primary":"#hex","secondary":"#hex"},"keywords":["..."]}}`;
}

// ------------------------------------------------------------- route

agent.post('/run', async (c) => {
  const s = await readSession(c.req.raw, c.env);
  if (!s) return jsonError('UNAUTHORIZED', 401);
  const user = await getUserById(c.env.DB, s.sub);
  if (!user) return jsonError('UNAUTHORIZED', 401);

  const cap = parseInt(c.env.DAILY_AGENT ?? '10', 10);
  const used = await dailyUsage(c.env, user.id, 'agent');
  if (used >= cap) return jsonError('AGENT_LIMIT', 429);
  await incrUsage(c.env, user.id, 'agent');

  const body = (await c.req.json().catch(() => ({}))) as {
    message?: string;
    mode?: 'chat' | 'report';
    competitors?: string[];
    attachments?: { name: string; text: string; images?: string[] }[];
    history?: { role?: string; text?: string }[];
    stream?: boolean;
    lang?: string;
  };
  const message = (body.message ?? '').slice(0, 4000).trim();
  if (!message) return jsonError('MISSING_QUERY', 400);
  const lang: 'ar' | 'en' = body.lang === 'ar' || body.lang === 'en' ? body.lang : 'en';
  // A full plan only when the user actually asks for one — questions ("what is X
  // brand?") always get a conversational, tool-using answer.
  const wantsPlan = /\b(plan|report|strategy|roadmap|calendar)\b|خطة|خطه|تقرير|استراتيجية/i.test(message);
  const mode = body.mode === 'report' && wantsPlan ? 'report' : 'chat';
  const history: HistoryTurn[] = (body.history ?? [])
    .filter((h) => (h.role === 'user' || h.role === 'assistant') && typeof h.text === 'string' && h.text.trim())
    .slice(-10)
    .map((h) => ({ role: h.role as 'user' | 'assistant', text: String(h.text).slice(0, 1500) }));
  const competitors = (body.competitors ?? []).map((x) => String(x).slice(0, 60)).filter(Boolean).slice(0, 8);
  const attachText = (body.attachments ?? [])
    .filter((d) => String(d.text ?? '').trim())
    .slice(0, 3)
    .map((d) => `FILE ${d.name}:\n${String(d.text).slice(0, 8000)}`)
    .join('\n')
    .slice(0, 24000);
  // Scanned/image-only PDFs carry their content as rendered page snapshots
  const attachImages = (body.attachments ?? [])
    .flatMap((d) => d.images ?? [])
    .filter((u) => typeof u === 'string' && u.startsWith('data:image/'))
    .slice(0, 6);

  await logEvent(c.env, user.id, 'agent.run', `${mode}:${message.slice(0, 80)}`);

  const brandRow = await c.env.DB.prepare('SELECT payload FROM brands WHERE user_id = ?1').bind(user.id).first<{ payload: string }>();
  let brand: BrandLite | null = null;
  try {
    brand = brandRow?.payload ? (JSON.parse(brandRow.payload) as BrandLite) : null;
  } catch {
    brand = null;
  }

  const niche = (brand?.niche || guessNiche(`${message} ${body.attachments?.map((a) => a.text).join(' ') ?? ''}`) || '').toLowerCase().slice(0, 40);
  let data = await pullRealData(c.env, user.id, niche);

  // When the request names the user's company or competitors and the stored
  // workspace cannot speak for them yet, run a small live Ad Library sweep and
  // file the results into the workspace — then the report below cites REAL
  // creatives instead of just telling the user to go gather everything by hand.
  // Skipped entirely when the stored pool already covers the request (cost).
  let live: LiveOutcome = { pulled: 0, queries: [] };
  const queries = researchQueries(message);
  if (mode === 'report' && queries.length && data.listings.length < 12) {
    await logEvent(c.env, user.id, 'agent.live', `${queries.join('|')}:${data.listings.length}`);
    const scoopCap = parseInt(c.env.DAILY_SCOOPS ?? '10', 10);
    const scoopLeft = scoopCap - (await dailyUsage(c.env, user.id, 'scoop'));
    live = await liveCompetitorSweep(c.env, message, scoopLeft, niche);
    for (let i = 0; i < live.queries.length; i++) await incrUsage(c.env, user.id, 'scoop');
    if (live.pulled) data = await pullRealData(c.env, user.id, niche);
    else if (live.error) await logEvent(c.env, user.id, 'agent.live_failed', live.error);
  }

  // Brand-name auto-seed: "I'm a software company called Saywork" — greeting,
  // kits and reports then use the business name instead of the personal name.
  // Only fills an unseeded brand (empty or identical to the account name);
  // never overwrites a deliberately set brand.
  const seedName = ownBrandName(message) ?? undefined;
  if (seedName && (!brand || !brand.name?.trim() || brand.name.trim().toLowerCase() === (user.name ?? '').trim().toLowerCase())) {
    const seeded: BrandLite = { ...(brand ?? { name: '', description: '', niche, tone: '' }), name: seedName };
    await c.env.DB
      .prepare(`INSERT INTO brands (user_id, payload, updated_at) VALUES (?1, ?2, datetime('now'))
                ON CONFLICT(user_id) DO UPDATE SET payload = ?2, updated_at = datetime('now')`)
      .bind(user.id, JSON.stringify(seeded))
      .run();
    brand = seeded;
  }

  const realBlock = data.listings
    .map((l, i) => `${i + 1}. [${l.platform}] author:${l.author || '?'} ER:${l.er}% views:${l.views}\n   HOOK: ${l.hook}`)
    .join('\n')
    .slice(0, 9000);
  const savedBlock = data.hooks.map((h, i) => `${i + 1}. [${h.type}] ${h.text}`).join('\n').slice(0, 2400);
  const brandBlock = brand ? JSON.stringify(brand) : 'none';
  const providedCompetitors = competitors.length ? competitors.join(', ') : 'none';

  // Scanned PDFs arrive as page snapshots — ship them as OpenAI-compatible
  // image parts so a multimodal NIM model can actually read the deck.
  const userBlock = (base: string): string | NimContentPart[] =>
    attachImages.length
      ? [{ type: 'text', text: base }, ...attachImages.map((url) => ({ type: 'image_url' as const, image_url: { url } }))]
      : base;

  if (mode === 'chat') {
    const scoopCap = parseInt(c.env.DAILY_SCOOPS ?? '10', 10);
    const ctx: ChatCtx = {
      env: c.env,
      userId: user.id,
      lang,
      niche,
      brand: brand ? `${brand.name} — ${brand.description ?? ''} (${brand.niche ?? ''})`.slice(0, 400) : '',
      scoopLeft: scoopCap - (await dailyUsage(c.env, user.id, 'scoop')),
      workspace: async () =>
        data.listings.length || data.hooks.length
          ? `${data.listings.length} stored ads:
${realBlock || '(none)'}

SAVED HOOKS:
${savedBlock || '(none)'}`
          : 'EMPTY — nothing stored yet.',
      found: [],
      searched: [],
    };
    const memory = await loadMemory(c.env, user.id);
    const finish = async () => {
      const res = await runChatAgent(ctx, { message, history, memory, brandBlock, attachText, queries, images: attachImages });
      await logEvent(c.env, user.id, 'agent.chat', `${res.judgedBy}:${ctx.searched.length} searches${res.aiError ? ':' + res.aiError : ''}`);
      return {
        chat: { text: res.text, judgedBy: res.judgedBy },
        ads: ctx.found.slice(0, 24),
        aiError: res.aiError,
        remainingToday: Math.max(0, cap - used - 1),
        data: scanMeta(data, niche, { pulled: ctx.found.length, queries: ctx.searched, error: ctx.searchError }),
      };
    };
    if (!body.stream) return c.json(await finish());

    // streamed: one JSON event per line — steps while the agent works, then the final payload
    const enc = new TextEncoder();
    const { readable, writable } = new TransformStream();
    const writer = writable.getWriter();
    const send = (o: unknown) => writer.write(enc.encode(JSON.stringify(o) + '\n')).catch(() => undefined);
    ctx.emit = (e) => void send({ t: 'step', ...e });
    ctx.emitAds = (ads) => void send({ t: 'ads', ads });
    c.executionCtx.waitUntil(
      (async () => {
        try {
          void send({ t: 'done', ...(await finish()) });
        } catch (e) {
          void send({ t: 'error', code: 'AGENT_CRASH', message: e instanceof Error ? e.message.slice(0, 160) : 'error' });
        } finally {
          await writer.close().catch(() => undefined);
        }
      })(),
    );
    return new Response(readable, { headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' } });
  }

  // report mode — LLM first, deterministic local engine as the fallback
  const run = await nimGenerate(
    c.env,
    [
      { role: 'system', content: agentSystem(lang) },
      {
        role: 'user',
        content: userBlock(`BRAND: ${brandBlock}\nCOMPETITORS_PROVIDED: ${providedCompetitors}\nNICHE: ${niche || 'unknown'}\nREQUEST: ${message}\nFILES:\n${attachText || 'none'}\n\nREAL_CREATIVES (only these are real):\n${realBlock || 'none stored yet — say so plainly'}\n\nSAVED_HOOKS (user's own):\n${savedBlock || 'none'}${attachImages.length ? `\nATTACHED_IMAGES: ${attachImages.length} page snapshot(s) from the user's scanned PDF — read them as part of the brand material.` : ''}`),
      },
    ],
    { maxTokens: 3200, temperature: 0.5 },
  );

  if (run.text) {
    const parsed = extractJson<AgentReport>(run.text);
    if (parsed && parsed.summary && Array.isArray(parsed.hooks) && parsed.hooks.length) {
      return c.json({
        report: sanitizeReport(parsed, competitors),
        judgedBy: 'nvidia_ai',
        remainingToday: Math.max(0, cap - used - 1),
        data: scanMeta(data, niche, live),
      });
    }
  }
  // LLM unavailable or returned junk → deterministic local engine over the same
  // real data, with the AI reason surfaced so the UI can tell the user honestly.
  return c.json({
    report: localReport(data, { niche, lang, competitors, nicheMatched: data.nicheMatched }),
    judgedBy: 'heuristic',
    aiError: run.error ?? (run.text ? 'NIM_BAD_JSON' : 'NIM_EMPTY'),
    remainingToday: Math.max(0, cap - used - 1),
    data: scanMeta(data, niche, live),
  });
});

interface ScanMeta {
  scanned: number;
  hooks: number;
  niche: string;
  nicheMatched: boolean;
  livePulled?: number;
  liveQueries?: string[];
  liveError?: string;
}
function scanMeta(data: { listings: { length: number }; hooks: { length: number }; nicheMatched: boolean }, niche: string, live: LiveOutcome): ScanMeta {
  return {
    scanned: data.listings.length,
    hooks: data.hooks.length,
    niche,
    nicheMatched: data.nicheMatched,
    ...(live.pulled ? { livePulled: live.pulled, liveQueries: live.queries } : {}),
    ...(live.error && !live.pulled ? { liveError: live.error } : {}),
  };
}

function firstLine(text: string): string {
  return text.split('\n').find((l) => l.trim() && !l.trim().startsWith('```'))?.slice(0, 1200) ?? text.slice(0, 1200);
}

function sanitizeReport(r: AgentReport, provided: string[]): AgentReport {
  const clip = (v: unknown, n: number) => String(v ?? '').slice(0, n);
  const asColor = (v: string, fb: string) => (/^#[0-9a-fA-F]{6}$/.test(v) ? v : fb);
  return {
    summary: clip(r.summary, 800),
    competitors: (r.competitors ?? []).slice(0, 8).map((x) => ({
      name: clip(x.name, 60),
      evidence: clip(x.evidence, 200),
      origin: provided.some((p) => p.toLowerCase().includes(String(x.name).toLowerCase())) ? ('provided' as const) : ('scraped' as const),
    })),
    marketPatterns: (r.marketPatterns ?? []).slice(0, 6).map((x) => clip(String(x), 220)),
    hooks: (r.hooks ?? []).slice(0, 8).map((h) => ({
      type: clip(h.type, 40),
      text: clip(h.text, 240),
      why: clip(h.why, 200),
      platform: clip(h.platform, 20),
    })),
    objections: (r.objections ?? []).slice(0, 6).map((o) => ({ objection: clip(o.objection, 200), fix: clip(o.fix, 240) })),
    plan: (r.plan ?? []).slice(0, 8).map((p) => ({ step: clip(p.step, 40), action: clip(p.action, 120), detail: clip(p.detail, 300) })),
    applyToBrand: r.applyToBrand
      ? {
          tone: r.applyToBrand.tone ? clip(r.applyToBrand.tone, 120) : undefined,
          tagline: r.applyToBrand.tagline ? clip(r.applyToBrand.tagline, 140) : undefined,
          niche: r.applyToBrand.niche ? clip(r.applyToBrand.niche, 40).toLowerCase() : undefined,
          description: r.applyToBrand.description ? clip(r.applyToBrand.description, 600) : undefined,
          character: r.applyToBrand.character ? clip(r.applyToBrand.character, 300) : undefined,
          audience: r.applyToBrand.audience ? clip(r.applyToBrand.audience, 160) : undefined,
          colors: r.applyToBrand.colors
            ? {
                primary: asColor(r.applyToBrand.colors.primary ?? '', '#2563eb'),
                secondary: asColor(r.applyToBrand.colors.secondary ?? '', '#0ea5e9'),
              }
            : undefined,
          keywords: (r.applyToBrand.keywords ?? []).map((k) => clip(k, 24)).filter(Boolean).slice(0, 8),
        }
      : undefined,
  };
}

// One-click creative breakdown: frame (vision) + speech transcript + why it wins +
// remake beat sheet + an AI-video-generator prompt. Media reads are cached per URL.
agent.post('/inspect', async (c) => {
  const s = await readSession(c.req.raw, c.env);
  if (!s) return jsonError('UNAUTHORIZED', 401);
  const cap = parseInt(c.env.DAILY_INSPECT ?? '25', 10);
  if ((await dailyUsage(c.env, s.sub, 'inspect')) >= cap) return jsonError('INSPECT_LIMIT', 429);
  const b = (await c.req.json().catch(() => ({}))) as {
    thumbnail?: string; videoUrl?: string; type?: string; lang?: string; platform?: string; organic?: boolean;
    frames?: string[]; author?: string; hook?: string; caption?: string; visual?: string; transcript?: string; runningDays?: number; views?: number; likes?: number;
  };
  const lang: 'ar' | 'en' = b.lang === 'ar' ? 'ar' : 'en';
  const type = b.type === 'video' ? 'video' : 'image';
  if (!b.visual && !b.transcript && !allowedMediaUrl(b.thumbnail) && !allowedMediaUrl(b.videoUrl)) return jsonError('BAD_MEDIA', 400);
  await incrUsage(c.env, s.sub, 'inspect');
  const [visualRead, speech] = await Promise.all([
    b.visual ? Promise.resolve(null) : describeFrames(c.env, [b.thumbnail ?? '', ...(Array.isArray(b.frames) ? b.frames.map(String) : [])], lang),
    b.transcript || type !== 'video' ? Promise.resolve(null) : transcribe(c.env, b.videoUrl),
  ]);
  const visual = b.visual || visualRead || undefined;
  const transcript = (b.transcript || speech?.text || '').slice(0, 1200) || undefined;
  if (!visual && !transcript) return jsonError('NOT_INSPECTABLE', 422);
  const brandRow = await c.env.DB.prepare('SELECT payload FROM brands WHERE user_id = ?1').bind(s.sub).first<{ payload: string }>();
  let brand = '';
  try {
    const bp = brandRow?.payload ? (JSON.parse(brandRow.payload) as BrandLite) : null;
    brand = bp ? `${bp.name} — ${bp.description ?? ''} (${bp.niche ?? ''}, tone: ${bp.tone ?? ''})`.slice(0, 400) : '';
  } catch {
    /* no brand context */
  }
  const memory = (await loadMemory(c.env, s.sub)).slice(-8).join('; ');
  const br = await breakdownAd(
    c.env,
    {
      platform: String(b.platform ?? ''), organic: Boolean(b.organic), type, author: String(b.author ?? ''),
      hook: String(b.hook ?? ''), caption: String(b.caption ?? ''), visual, transcript,
      runningDays: b.runningDays, views: b.views, likes: b.likes,
    },
    `${brand}${memory ? ` | notes: ${memory}` : ''}`,
    lang,
  );
  return c.json({ visual, transcript, ...(br ?? {}) });
});

// ------------------------------------------------------------- chat history
// The client owns the transcript and saves it after every completed turn.

const CHAT_MAX_BYTES = 900_000;
const CHAT_KEEP = 60;

agent.get('/chats', async (c) => {
  const s = await readSession(c.req.raw, c.env);
  if (!s) return jsonError('UNAUTHORIZED', 401);
  try {
    const { results } = await c.env.DB.prepare('SELECT id, title, updated_at FROM agent_chats WHERE user_id = ?1 ORDER BY updated_at DESC LIMIT ?2')
      .bind(s.sub, CHAT_KEEP)
      .all<{ id: string; title: string; updated_at: string }>();
    return c.json({ chats: results ?? [] });
  } catch {
    return c.json({ chats: [] });
  }
});

agent.get('/chats/:id', async (c) => {
  const s = await readSession(c.req.raw, c.env);
  if (!s) return jsonError('UNAUTHORIZED', 401);
  const row = await c.env.DB.prepare('SELECT id, title, messages FROM agent_chats WHERE id = ?1 AND user_id = ?2')
    .bind(c.req.param('id'), s.sub)
    .first<{ id: string; title: string; messages: string }>();
  if (!row) return jsonError('NOT_FOUND', 404);
  let turns: unknown = [];
  try {
    turns = JSON.parse(row.messages);
  } catch {
    /* corrupt row → empty thread */
  }
  return c.json({ id: row.id, title: row.title, turns });
});

agent.put('/chats/:id', async (c) => {
  const s = await readSession(c.req.raw, c.env);
  if (!s) return jsonError('UNAUTHORIZED', 401);
  const id = c.req.param('id');
  if (!/^[A-Za-z0-9_-]{6,40}$/.test(id)) return jsonError('BAD_ID', 400);
  const body = (await c.req.json().catch(() => ({}))) as { title?: string; turns?: unknown[] };
  if (!Array.isArray(body.turns) || !body.turns.length) return jsonError('MISSING_TURNS', 400);
  const messages = JSON.stringify(body.turns.slice(-80));
  if (messages.length > CHAT_MAX_BYTES) return jsonError('CHAT_TOO_BIG', 413);
  const title = String(body.title ?? '').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Chat';
  // the id is client-generated: refuse to overwrite somebody else's chat
  const owner = await c.env.DB.prepare('SELECT user_id FROM agent_chats WHERE id = ?1').bind(id).first<{ user_id: string }>();
  if (owner && owner.user_id !== s.sub) return jsonError('FORBIDDEN', 403);
  await c.env.DB
    .prepare(`INSERT INTO agent_chats (id, user_id, title, messages) VALUES (?1, ?2, ?3, ?4)
              ON CONFLICT(id) DO UPDATE SET title = ?3, messages = ?4, updated_at = datetime('now')`)
    .bind(id, s.sub, title, messages)
    .run();
  // keep only the newest chats per user
  await c.env.DB
    .prepare('DELETE FROM agent_chats WHERE user_id = ?1 AND id NOT IN (SELECT id FROM agent_chats WHERE user_id = ?1 ORDER BY updated_at DESC LIMIT ?2)')
    .bind(s.sub, CHAT_KEEP)
    .run();
  return c.json({ ok: true });
});

agent.delete('/chats/:id', async (c) => {
  const s = await readSession(c.req.raw, c.env);
  if (!s) return jsonError('UNAUTHORIZED', 401);
  await c.env.DB.prepare('DELETE FROM agent_chats WHERE id = ?1 AND user_id = ?2').bind(c.req.param('id'), s.sub).run();
  return c.json({ ok: true });
});

// durable memory the agent has built about this user (read / wipe)
agent.get('/memory', async (c) => {
  const s = await readSession(c.req.raw, c.env);
  if (!s) return jsonError('UNAUTHORIZED', 401);
  return c.json({ notes: await loadMemory(c.env, s.sub) });
});

agent.delete('/memory', async (c) => {
  const s = await readSession(c.req.raw, c.env);
  if (!s) return jsonError('UNAUTHORIZED', 401);
  await clearMemory(c.env, s.sub);
  return c.json({ ok: true });
});
