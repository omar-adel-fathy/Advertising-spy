// /api/analysis/* — the AdSpyer analysis engine.
//
// Design (better than a generic "analyze this" prompt):
//  - Rubric-based scoring: 5 weighted sub-scores (hook strength, retention
//    structure, offer clarity, emotional pull, proof & credibility) that sum to
//    the 0..100 score, so every verdict is explainable and comparable.
//  - Hook technique taxonomy constrains the model naming instead of vague words.
//  - Objection handling is a mapping: objection + how a better script would
//    counter it — actionable, not just a list.
//  - Metric grounding: when a scooped item is analyzed, its REAL platform
//    metrics (views/likes/comments/shares/saves + derived engagement rate) are
//    injected with source/confidence labels — the model reasons from data.
//  - Inference flies through NVIDIA NIM with key/model rotation + KV cache.
//    If no keys/RPM exhausted → deterministic local heuristic (honest labeling).
import { Hono } from 'hono';
import { Env } from '../env';
import { extractJson, nimGenerate } from '../nvidia';
import { dailyUsage, incrUsage } from '../db';
import { logEvent } from '../audit';
import { jsonError, readSession } from '../auth';
import { transcribe, describeVisual } from '../media';

export const analysis = new Hono<{ Bindings: Env }>();

// ---------------------------------------------------------------- schema

export interface AnalysisStep {
  step: string; // timing, e.g. "0-3s"
  label: string;
  detail: string;
}

export interface Fact {
  value: number | string; // UNAVAILABLE string marks "platform does not disclose"
  source: 'platform_api' | 'derived' | 'estimated';
  sourceLabel: string;
  confidence: 'high' | 'medium' | 'low';
}

export interface AnalysisResult {
  score: number; // 0..100 = sum of breakdown values
  grade: 'A' | 'B' | 'C' | 'D' | 'F';
  contentType: string;
  contentTypeNote: string;
  hookType: string; // MUST be from the taxonomy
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
  /** what the analysis really looked at */
  transcript?: string;
  visual?: string;
  judgedBy: 'nvidia_ai' | 'heuristic';
  sourceNote: string;
}

export const UNAVAILABLE = 'غير متاح';

interface Metrics {
  views?: number | null;
  likes?: number | null;
  comments?: number | null;
  shares?: number | null;
  saves?: number | null;
}

interface MediaCtx {
  source: string;
  title: string;
  caption: string;
  author: string;
  publishedAt?: string;
  metrics?: Metrics;
  type?: string;
  thumbnail?: string;
  videoUrl?: string;
  transcript?: string;
  visual?: string;
}

// ---------------------------------------------------------------- prompts

const HOOK_TAXONOMY =
  'curiosity_gap | bold_claim | question_hook | negative_hook (mistake/fear) | before_after | mistake_hook | fomo | statistic_hook | story_hook | challenge_hook | pov_hook | comparison_hook | authority_hook | social_proof | list_hook | offer_hook';

const CONTENT_TAXONOMY = 'educational | listicle | sales | story | entertain | compare | trend | testimonial';

function factsBlock(ctx: MediaCtx, lang: 'ar' | 'en'): string {
  const m = ctx.metrics ?? {};
  const rows: string[] = [];
  const f = (v: unknown, labelAr: string, labelEn: string) => {
    const known = typeof v === 'number' && Number.isFinite(v) && v > 0;
    rows.push(`- ${lang === 'ar' ? labelAr : labelEn}: ${known ? fmt(v) : UNAVAILABLE_LABEL(lang)}${known ? '' : fmtUnknownNote(lang)}`);
  };
  f(m.views, 'المشاهدات', 'views');
  f(m.likes, 'الإعجابات', 'likes');
  f(m.comments, 'التعليقات', 'comments');
  f(m.shares, 'المشاركات', 'shares');
  f(m.saves, 'الحفظ', 'saves');
  const er = engagementRate(m);
  rows.push(`- ${lang === 'ar' ? 'معدل التفاعل (الأشكال 4 + مشاركة + حفظ ÷ المشاهدات × 100)' : 'engagement rate ((likes+comments+shares+saves)/views*100)'}: ${
    er === null ? `${UNAVAILABLE_LABEL(lang)}${fmtUnknownNote(lang)}` : `${er.toFixed(2)}% (derived)`
  }`);
  return rows.join('\n');
}

function UNAVAILABLE_LABEL(lang: 'ar' | 'en'): string {
  return lang === 'ar' ? 'غير متاح (المنصة لا تعرضه)' : 'unavailable (platform does not disclose)';
}
function fmtUnknownNote(lang: 'ar' | 'en'): string {
  return lang === 'ar' ? ' — لا تختلق رقمًا وابدأ من الجودة أو التجربة المستفادة' : ' — never invent a number; reason from copy quality instead';
}
function fmt(v: unknown): string {
  const n = Number(v);
  if (n >= 1e9) return `${(n / 1e9).toFixed(1)}B`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  return String(n);
}

export function engagementRate(m: Metrics): number | null {
  const views = m.views ?? null;
  if (!views || views <= 0) return null;
  const pos = (m.likes ?? 0) + (m.comments ?? 0) + (m.shares ?? 0) + (m.saves ?? 0);
  if (pos === 0) return 0;
  return (pos / views) * 100;
}

// NOTE: prompts — single source of truth lives in systemPrompt()/userPrompt*().
function systemPrompt(lang: 'ar' | 'en'): string {
  return `You are a world-class direct-response creative director who analyzed thousands of winning short-form ads (TikTok/Reels/Shorts/Meta). You judge competitor scripts.

Hard rules:
1. Ground every point in the actual text and structure. If platform metrics are given, cite them; if a metric is unavailable, say so (never invent numbers).
2. Specific beats generic. Every line must name a technique, a timing, or an exact change. Forbid filler like "make it more engaging".
3. Answer in ${lang === 'ar' ? 'فصحى عربية واضحة' : 'English'}.
4. Reply with EXACTLY one JSON object, no markdown fences, no commentary.

Scoring rubric (strict — a perfect 100 must be nearly impossible; strong winners land 70-80):
- hook_strength 0-25: does second 0-3 earn the next 3 seconds? specificity, curiosity gap, POV, proof, bold promise count; generic intros fail.
- retention_structure 0-25: open loops, pacing, payoff order, pattern breaks across the script.
- offer_clarity 0-20: what is offered, for whom, why buy now.
- emotional_pull 0-15: desperation, desire, status, relief — is it felt, not just claimed?
- proof_credibility 0-15: receipts, numbers, testimonials, authority.

Schema (keys and allowed values):
{
 "score": <int, sum of breakdown>,
 "grade": "A|B|C|D|F",
 "contentType": "${CONTENT_TAXONOMY}",
 "contentTypeNote": "<1 sentence>",
 "hookType": "<one of ${HOOK_TAXONOMY}>",
 "hookText": "<exact hook line>",
 "hookOpener": "<how the opening mechanically grabs attention, 1 sentence>",
 "breakdown": [<5 items {label,value,max,note} exactly as the rubric labels>],
 "signals": [<2-5 evidence-backed performance signals, cite numbers when given>],
 "structure": [<4-7 beats {step:"0-3s"...,label,detail}>],
 "pros": [...], "cons": [...],
 "objections": [<2-4 {objection,fix}> — real buyer objections the script misses + the exact counter-copy],
 "whatToLearn": [...], "howToCompete": [<concrete competitive moves>],
 "recommendation": "<copy / adapt / avoid + why, 2-4 sentences>",
 "rewriteHook": "<your sharper hook, same language>"
}`;
}

function userPromptScript(text: string, lang: 'ar' | 'en'): string {
  // 6k chars is far beyond any real short-form script — longer input is pure token burn
  return `Judge this marketing script/hook text.
---
${text.slice(0, 6000)}
---
Reply with the JSON object only.`;
}

function userPromptItem(ctx: MediaCtx, lang: 'ar' | 'en'): string {
  const facts = factsBlock(ctx, lang);
  return `Judge this competitor ${ctx.source} ad/post given its REAL platform metrics.

Title: ${ctx.title || '(none)'}
Author: ${ctx.author || '(unknown)'}
Published: ${ctx.publishedAt || '(unknown)'}
Caption/script text:
---
${(ctx.caption || ctx.title || '').slice(0, 4000)}
---
${ctx.transcript ? `SPOKEN WORDS (real speech-to-text transcript of the video — judge the actual script from this):\n---\n${ctx.transcript}\n---\n` : 'SPOKEN WORDS: not available (no audio could be transcribed) — do not claim to know what is said.\n'}${ctx.visual ? `WHAT THE CREATIVE SHOWS (read from the actual frame):\n---\n${ctx.visual}\n---\n` : 'VISUALS: not available — do not describe visuals you were not given.\n'}
Platform metrics (source=platform API; anything marked unavailable must NOT be invented):
${facts}

Weigh the rubric against actual engagement: outlier engagement changes the verdict. Reply with the JSON object only.`;
}

// ---------------------------------------------------------------- local heuristic (fallback, honest)

function heuristicResult(text: string, ctx?: MediaCtx, lang: 'ar' | 'en' = 'ar'): AnalysisResult {
  const t = text.trim();
  const firstLine = t.split(/\n|\./)[0]?.slice(0, 140) ?? '';
  const words = t.split(/\s+/).filter(Boolean).length;
  const hasNumbers = /\d/.test(t);
  const hasQuestion = /[?؟]/.test(t);
  const hasCta = /(اشترك|اضغط|اطلب|كود الخصم|subscribe|click|order|code|buy now|link in bio)/i.test(t);
  const hasProof = /(نتيجة|دقيقة|أسبوع|قبل|بعد|proof|weeks|days|result|before|after|٪|%)/i.test(t);
  const er = ctx?.metrics ? engagementRate(ctx.metrics) : null;

  const hookStrength = Math.min(25, (hasQuestion ? 14 : 12) + (hasNumbers ? 6 : 0) + (firstLine.length <= 60 ? 5 : 2));
  const retention = Math.min(25, words >= 40 && words <= 160 ? 17 : 10);
  const offer = Math.min(20, hasCta ? 12 : 5) + (t.length > 200 ? 4 : 0);
  const emotional = hasQuestion ? 10 : 7;
  const proof = hasProof ? 11 : 5;
  const score = hookStrength + retention + offer + emotional + proof;
  const ar = lang === 'ar';

  const facts: Record<string, Fact> | undefined = ctx?.metrics
    ? {
        views: fact(ctx.metrics.views, 'platform_api', '/views', ar),
        likes: fact(ctx.metrics.likes, 'platform_api', '/likes', ar),
        comments: fact(ctx.metrics.comments, 'platform_api', '/comments', ar),
        shares: fact(ctx.metrics.shares, 'platform_api', '/shares', ar),
        saves: fact(ctx.metrics.saves, 'platform_api', '/saves', ar),
        engagementRate: er === null
          ? { value: UNAVAILABLE, source: 'estimated', sourceLabel: ar ? 'لا يمكن حسابه — مشاهدات غير متاحة' : 'not computable — views unavailable', confidence: 'low' }
          : { value: Number(er.toFixed(2)), source: 'derived', sourceLabel: ar ? 'محسوب من الأرقام الظاهرة' : 'derived from public metrics', confidence: 'medium' },
      }
    : undefined;

  return {
    score,
    grade: score >= 80 ? 'A' : score >= 65 ? 'B' : score >= 50 ? 'C' : score >= 35 ? 'D' : 'F',
    contentType: hasNumbers ? 'listicle' : hasQuestion ? 'story' : 'sales',
    contentTypeNote: ar ? 'تصنيف هيورستك محلي (بدون AI).' : 'Local heuristic classification (no AI).',
    hookType: hasQuestion ? 'question_hook' : hasNumbers ? 'statistic_hook' : 'bold_claim',
    hookText: firstLine,
    hookOpener: ar ? 'افتتاح مباشر يحاول شد الانتباه في أول الثوان.' : 'Direct opener attempting early attention capture.',
    breakdown: [
      { label: 'hook_strength', value: hookStrength, max: 25, note: ar ? 'تقدير محلي' : 'local estimate' },
      { label: 'retention_structure', value: retention, max: 25, note: ar ? 'تقدير محلي' : 'local estimate' },
      { label: 'offer_clarity', value: offer, max: 20, note: ar ? 'تقدير محلي' : 'local estimate' },
      { label: 'emotional_pull', value: emotional, max: 15, note: ar ? 'تقدير محلي' : 'local estimate' },
      { label: 'proof_credibility', value: proof, max: 15, note: ar ? 'تقدير محلي' : 'local estimate' },
    ],
    signals: [
      ...(er !== null ? [(ar ? `معدل تفاعل محسوب: ` : `derived engagement rate: `) + er.toFixed(2) + '%'] : []),
      hasCta ? (ar ? 'يوجد CTA صريح' : 'explicit CTA present') : ar ? 'لا يوجد CTA صريح' : 'no explicit CTA',
    ],
    structure: [{ step: '0-3s', label: ar ? 'Hook' : 'Hook', detail: firstLine }],
    pros: [ar ? 'نص مباشر' : 'direct copy'],
    cons: [ar ? 'تحليل هيورستك تقديري — AI غير متاح الآن' : 'heuristic estimate — AI unavailable right now'],
    objections: [],
    whatToLearn: [],
    howToCompete: [],
    recommendation: ar
      ? 'محرك AI غير متوفر الآن (مفتاح أو حصة). هذا تقدير محلي مُعلن — عُد لاحقًا لتحليل كامل.'
      : 'AI engine unavailable right now (key or quota). This is a disclosed local estimate — come back later for the full pass.',
    rewriteHook: undefined,
    facts,
    judgedBy: 'heuristic',
    sourceNote: ar
      ? 'تحليل هيورستك محلي بدون AI — تعامل معه كتقدير.'
      : 'Local heuristic without AI — treat as an estimate.',
  };
}

function fact(v: number | null | undefined, source: Fact['source'], pathEn: string, ar: boolean): Fact {
  const known = typeof v === 'number' && Number.isFinite(v) && v > 0;
  return known
    ? { value: v, source, sourceLabel: ar ? 'من المنصة مباشرة' : `direct from platform ${pathEn}`, confidence: 'high' }
    : { value: UNAVAILABLE, source: 'estimated', sourceLabel: ar ? 'المنصة لا تعرضه' : 'not disclosed by platform', confidence: 'low' };
}

// ---------------------------------------------------------------- routes

interface ScriptBody {
  text?: string;
  lang?: 'ar' | 'en';
  item?: MediaCtx; // optional metric grounding
}

analysis.post('/script', async (c) => {
  const s = await readSession(c.req.raw, c.env);
  if (!s) return jsonError('UNAUTHORIZED', 401);
  const body = (await c.req.json().catch(() => ({}))) as ScriptBody;
  await logEvent(c.env, s.sub, 'analysis.script', body.text || body.item?.caption || '');
  const itemText = body.item?.caption || body.item?.title || '';
  const text = (body.text ?? itemText).trim();
  if (text.length < 20) return jsonError('TOO_SHORT', 400);
  const lang = body.lang === 'en' ? 'en' : 'ar';

  const cap = parseInt(c.env.DAILY_ANALYSES ?? '30', 10);
  const used = await dailyUsage(c.env, s.sub, 'analysis');
  if (used >= cap) return jsonError('ANALYSIS_LIMIT', 429);

  const key = `analysis:v3:${lang}:${text.length}:${h01(text)}:${body.item?.source ?? ''}:${h01((body.item?.videoUrl ?? '') + (body.item?.thumbnail ?? ''))}`;
  const hit = await c.env.CACHE.get(key);
  if (hit) {
    await incrUsage(c.env, s.sub, 'analysis');
    return c.json({ result: JSON.parse(hit) as AnalysisResult, cached: true, remainingToday: Math.max(0, cap - used - 1) });
  }

  // Hard wall-clock budget: the old chain (frame read → model fallbacks × keys, 40-45s
  // each) could run for many minutes and leave the user staring at "analyzing…".
  // Every stage is now raced against the budget; past it we answer honestly with the
  // heuristic instead of hanging.
  const started = Date.now();
  const BUDGET_MS = 70_000;
  const left = () => Math.max(0, BUDGET_MS - (Date.now() - started));

  // Look at the real creative: transcribe the audio and read the frame (both cached, best-effort)
  let transcript: string | undefined;
  let visual: string | undefined;
  if (body.item) {
    const [tr, vis] = await Promise.all([
      body.item.type === 'image' ? Promise.resolve(null) : withDeadline(transcribe(c.env, body.item.videoUrl), 25_000, null),
      withDeadline(describeVisual(c.env, body.item.thumbnail, lang), 22_000, null),
    ]);
    transcript = tr?.text;
    visual = vis ?? undefined;
    body.item = { ...body.item, transcript, visual };
  }

  const run = await withDeadline(
    nimGenerate(c.env, [
      { role: 'system', content: systemPrompt(lang) },
      { role: 'user', content: body.item ? userPromptItem(body.item, lang) : userPromptScript(text, lang) },
    ], { maxTokens: 2200, temperature: 0.25, timeoutMs: 30_000, budgetMs: Math.max(30_000, left()) }),
    Math.max(30_000, left()) + 8_000,
    { text: null, judgedBy: 'none' as const, error: 'AI_TIMEOUT' },
  );

  const parsed = run.text ? extractJson<AnalysisResult>(run.text) : null;
  console.log(`analysis: run.judgedBy=${run.judgedBy} run.error=${run.error ?? '-'} parsed=${parsed ? 'yes' : 'no'} head=${(run.text ?? '').slice(0, 240)}`);
  const result = parsed ? hardenAI(parsed, lang) : heuristicResult(text, body.item, lang);
  result.transcript = transcript;
  result.visual = visual;
  if (parsed) {
    const used: string[] = [lang === 'ar' ? 'النص' : 'copy'];
    if (transcript) used.push(lang === 'ar' ? 'تفريغ الصوت' : 'audio transcript');
    if (visual) used.push(lang === 'ar' ? 'الصورة' : 'visual frame');
    result.sourceNote = (lang === 'ar' ? 'تحليل AI اعتمد على: ' : 'AI analysis based on: ') + used.join(' + ');
  }

  if (parsed) await c.env.CACHE.put(key, JSON.stringify(result), { expirationTtl: 7 * 86400 });
  await incrUsage(c.env, s.sub, 'analysis');
  return c.json({ result, cached: false, judgedBy: result.judgedBy, remainingToday: Math.max(0, cap - used - 1), aiError: parsed ? undefined : run.error });
});

analysis.post('/remix', async (c) => {
  const s = await readSession(c.req.raw, c.env);
  if (!s) return jsonError('UNAUTHORIZED', 401);
  const body = (await c.req.json().catch(() => ({}))) as { text?: string; brand?: string; lang?: 'ar' | 'en'; tone?: string };
  await logEvent(c.env, s.sub, 'analysis.remix', body.text || '');
  const text = (body.text ?? '').trim();
  if (text.length < 10) return jsonError('TOO_SHORT', 400);
  const lang = body.lang === 'en' ? 'en' : 'ar';

  const cap = parseInt(c.env.DAILY_ANALYSES ?? '30', 10);
  const used = await dailyUsage(c.env, s.sub, 'analysis');
  if (used >= cap) return jsonError('ANALYSIS_LIMIT', 429);

  let brand = '{}';
  try {
    brand = body.brand ? JSON.stringify(typeof body.brand === 'string' ? JSON.parse(body.brand) : body.brand) : '{}';
  } catch {
    /* keep empty */
  }
  // no profile sent (fresh device / cleared storage) → use the one saved on the account
  if (brand === '{}') {
    const row = await c.env.DB.prepare('SELECT payload FROM brands WHERE user_id = ?1').bind(s.sub).first<{ payload: string }>();
    if (row?.payload) brand = row.payload.slice(0, 2000);
  }

  const sys = `You rewrite winning ads into ORIGINAL scripts for the user's brand. Keep the proven structural skeleton, replace the words. ${lang === 'ar' ? 'اكتب بالفصحى العربية الطبيعية (نفس لهجة الإعلانات).' : 'Write natural marketing English.'} Reply with EXACTLY one JSON object: {"hook":"...","script":["beat","beat","beat","beat"],"cta":"...","tips":["3 execution tips"]}. No fences.`;
  const usr = `Original winner:\n---\n${text.slice(0, 4000)}\n---\nBrand profile: ${brand}\nTone: ${body.tone ?? 'confident'}\nProduce the new script now.`;

  const run = await nimGenerate(c.env, [
    { role: 'system', content: sys },
    { role: 'user', content: usr },
  ], { maxTokens: 2400, temperature: 0.7, timeoutMs: 30_000, budgetMs: 60_000 });
  const parsed = run.text ? extractJson<{ hook: string; script: string[]; cta: string; tips: string[] }>(run.text) : null;
  if (parsed) {
    await incrUsage(c.env, s.sub, 'analysis');
    return c.json({ result: parsed, judgedBy: 'nvidia_ai' });
  }
  return jsonError(run.error ?? 'REMIX_UNAVAILABLE', 503);
});

function hardenAI(parsed: AnalysisResult, lang: 'ar' | 'en'): AnalysisResult {
  const r: AnalysisResult = { ...parsed };
  r.score = clampInt(
    (r.breakdown ?? []).reduce((acc: number, b) => acc + (Number(b?.value) || 0), 0) || Number(r.score ?? 0),
    0,
    100,
  );
  r.grade = scoreGrade(r.score);
  if (!Array.isArray(r.breakdown) || r.breakdown.length === 0) {
    r.breakdown = [
      { label: 'hook_strength', value: 0, max: 25, note: '' },
      { label: 'retention_structure', value: 0, max: 25, note: '' },
      { label: 'offer_clarity', value: 0, max: 20, note: '' },
      { label: 'emotional_pull', value: 0, max: 15, note: '' },
      { label: 'proof_credibility', value: 0, max: 15, note: '' },
    ];
  }
  const arr = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : []);
  r.signals = arr(r.signals);
  r.pros = arr(r.pros);
  r.cons = arr(r.cons);
  r.whatToLearn = arr(r.whatToLearn);
  r.howToCompete = arr(r.howToCompete);
  r.structure = (Array.isArray(r.structure) ? r.structure : []).slice(0, 8).map((x) => ({
    step: String(x?.step ?? ''),
    label: String(x?.label ?? ''),
    detail: String(x?.detail ?? ''),
  }));
  r.objections = (Array.isArray(r.objections) ? r.objections : []).map((o) => (typeof o === 'string' ? { objection: o, fix: '' } : { objection: String(o?.objection ?? ''), fix: String(o?.fix ?? '') }));
  r.hookText = String(r.hookText ?? '');
  r.hookOpener = String(r.hookOpener ?? '');
  r.recommendation = String(r.recommendation ?? '');
  r.judgedBy = 'nvidia_ai';
  r.sourceNote = lang === 'ar' ? 'تحليل AI (تقديري — راجعه بعينك).' : 'AI analysis (estimate — give it your own pass).';
  return r;
}

function scoreGrade(score: number): AnalysisResult['grade'] {
  return score >= 80 ? 'A' : score >= 65 ? 'B' : score >= 50 ? 'C' : score >= 35 ? 'D' : 'F';
}

function clampInt(n: number, lo: number, hi: number): number {
  const i = Math.round(Number(n) || 0);
  return Math.max(lo, Math.min(hi, i));
}

/** Resolves to `fallback` if `p` hasn't settled within `ms` (or rejects). */
function withDeadline<T>(p: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise<T>((resolve) => {
    const timer = setTimeout(() => resolve(fallback), ms);
    p.then(
      (v) => { clearTimeout(timer); resolve(v); },
      () => { clearTimeout(timer); resolve(fallback); },
    );
  });
}

function h01(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16);
}

// legacy single-string entry kept for compatibility with the mobile client
analysis.post('/remix-legacy', (c) => c.json({ error: 'USE /remix' }, 410));
