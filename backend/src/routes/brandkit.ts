// /api/brandkit — generates the brand kit from the profile + uploaded document
// text. NVIDIA NIM when keys exist; otherwise a deterministic local generator.
// Nothing is fabricated server-side: the kit is always derived from text the
// user actually provided (profile fields and/or extracted document text).
import { Hono } from 'hono';
import { Env } from '../env';
import { extractJson, nimGenerate } from '../nvidia';
import { getUserById, dailyUsage, incrUsage } from '../db';
import { jsonError, readSession } from '../auth';
import { logEvent } from '../audit';

export const brandkit = new Hono<{ Bindings: Env }>();

export interface BrandKit {
  name: string;
  tagline: string;
  niche: string;
  tone: string;
  description: string;
  character: string;
  audience: string;
  colors: { primary: string; secondary: string };
  keywords: string[];
}

export const UNAVAILABLE = 'غير متاح';

// ------------------------------------------------------------- heuristic kit

const PALETTES: Record<string, { primary: string; secondary: string }[]> = {
  fitness: [{ primary: '#ea580c', secondary: '#f59e0b' }],
  wellness: [{ primary: '#059669', secondary: '#14b8a6' }],
  skincare: [{ primary: '#db2777', secondary: '#f472b6' }],
  beauty: [{ primary: '#db2777', secondary: '#f472b6' }],
  saas: [{ primary: '#0891b2', secondary: '#22d3ee' }],
  tech: [{ primary: '#2563eb', secondary: '#0ea5e9' }],
  home: [{ primary: '#b45309', secondary: '#d97706' }],
  food: [{ primary: '#dc2626', secondary: '#f97316' }],
  education: [{ primary: '#4f46e5', secondary: '#818cf8' }],
  fashion: [{ primary: '#9333ea', secondary: '#c026d3' }],
  finance: [{ primary: '#047857', secondary: '#34d399' }],
  gaming: [{ primary: '#7c3aed', secondary: '#ec4899' }],
};

const NICHE_WORDS: Record<string, string[]> = {
  fitness: ['gym', 'workout', 'fitness', 'protein', 'training', 'coach', ' reps', 'lipos', 'جيم', 'تمرين', 'نادي', 'كيتو', 'بروتين'],
  skincare: ['skincare', 'skin', 'serum', 'spf', 'acne', 'retinol', 'بشرة', 'سيروم', 'حبوب'],
  beauty: ['makeup', 'lipstick', 'mascara', 'مكياج', 'حواجب', 'rouge'],
  wellness: ['supplement', 'sleep', 'stress', 'meditation', 'صحة', 'نوم', 'توتر', 'فيتامين'],
  saas: ['saas', 'dashboard', 'software', 'api', 'crm', 'platform', 'workflow', 'app ', 'برمجيات', 'منصة', 'تطبيق'],
  home: ['furniture', 'sofa', 'kitchen', 'decor', 'mattress', 'مفروشات', 'مطبخ', 'ديكور'],
  food: ['restaurant', 'snack', 'coffee', 'keto', 'meal', 'مطعم', 'قهوة', 'وجبة'],
  education: ['course', 'learn', 'tutorial', 'masterclass', 'كورس', 'تعلم', 'شرح'],
  fashion: ['outfit', 'dress', 'sneaker', 'hoodie', 'أزياء', 'فستان', 'تیشيرت'],
  finance: ['invest', 'trading', 'crypto', 'budget', 'استثمار', 'توفير', 'ميزانية'],
  gaming: ['gaming', 'game', 'fps', 'laptop', 'جيمنج', 'لعبة'],
  tech: ['gadget', 'phone', 'charger', 'electronics', 'جهاز', 'شاحن'],
};

const STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'your', 'yours', 'our', 'from', 'have', 'just', 'about', 'every', 'when', 'what', 'will', 'their', 'them', 'then', 'they', 'want', 'like', 'make', 'more', 'most', 'than', 'only', 'over', 'into', 'also', 'very', 'much', 'been', 'were', 'some', 'such', 'here', 'there', 'because', 'after', 'before', 'while', 'still', 'even', 'ever', 'never', 'always', 'without', 'really', 'actually', 'stop', 'scrolling',
  'فيه', 'كده', 'دة', 'دي', 'ده', 'على', 'عن', 'الى', 'إلى', 'اللي', 'الذى', 'التي', 'كل', 'مش', 'مفيش', 'هيفيدك', 'بس', 'دا', 'كان', 'هتكون', 'هي', 'هنى', 'انت', 'أنت', 'معايا', 'معاك', 'عشان', 'لأن', 'بقى', 'خلاص', 'اوى', 'أوى', 'كلما', 'بينما', 'عندما', 'إن', 'ان',
]);

function detectNiche(text: string): string {
  const low = ` ${text.toLowerCase()} `;
  let best = '';
  let bestScore = 0;
  for (const [niche, words] of Object.entries(NICHE_WORDS)) {
    const score = words.reduce((acc, w) => acc + (low.includes(w.toLowerCase()) ? 1 : 0), 0);
    if (score > bestScore) {
      bestScore = score;
      best = niche;
    }
  }
  return best;
}

function keywordsFrom(text: string, cap: number): string[] {
  const clean = text.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ');
  const freq = new Map<string, number>();
  for (const w of clean.split(/\s+/)) {
    if (w.length < 4 || STOPWORDS.has(w)) continue;
    freq.set(w, (freq.get(w) ?? 0) + 1);
  }
  return [...freq.entries()].sort((a, b) => b[1] - a[1]).slice(0, cap).map(([w]) => w);
}

function heuristicKit(profile: { name?: string; description?: string; niche?: string }, docsText: string, lang: string): BrandKit {
  const corpus = `${profile.description ?? ''} ${docsText}`.trim();
  const niche = detectNiche(corpus) || profile.niche || (lang === 'ar' ? 'عام' : 'general');
  const palette = (PALETTES[niche] ?? PALETTES.tech)[0];
  const exclam = (corpus.match(/!/g) ?? []).length;
  const per1000 = corpus.length ? (exclam * 1000) / corpus.length : 0;
  const tone =
    per1000 > 4 ? (lang === 'ar' ? 'عالي الطاقة، حماسي' : 'high-energy, hype') : per1000 > 1 ? (lang === 'ar' ? 'ودود، مباشر' : 'friendly, direct') : lang === 'ar' ? 'هادي، واثق' : 'calm, confident';
  const firstSentence = corpus.split(/[.!؟?\n]/).map((s) => s.trim()).find((s) => s.length > 24) ?? '';
  const name = (profile.name ?? '').trim() || firstSentence.split(/\s+/).slice(0, 2).join(' ') || (lang === 'ar' ? 'براندي' : 'My brand');
  const tagline = firstSentence.slice(0, 90) || (lang === 'ar' ? 'الخيار اللي يستاهلوه جمهورك' : 'The choice your audience deserves');
  const audience =
    /\b(women|ladies|للنساء)\b/i.test(corpus)
      ? lang === 'ar' ? 'نساء 20-35' : 'women 20-35'
      : /\b(men|gents|للرجال)\b/i.test(corpus)
        ? lang === 'ar' ? 'رجال 20-35' : 'men 20-35'
        : /\b(students|طلاب)\b/i.test(corpus)
          ? lang === 'ar' ? 'طلاب وشباب' : 'students & young adults'
          : lang === 'ar' ? 'جمهور 22-40 يهتم بالنتائج' : 'adults 22-40 who care about results';
  return {
    name,
    tagline,
    niche,
    tone,
    description: (profile.description || firstSentence).slice(0, 400),
    character: lang === 'ar' ? 'صوت واثق، يجامل والجمهور ويعرف حقولهم الصغيرة' : 'a confident voice that talks to its audience like a smart friend',
    audience,
    colors: palette,
    keywords: keywordsFrom(corpus, 8),
  };
}

// ------------------------------------------------------------- LLM prompt

function kitSystem(lang: string): string {
  return `You are a world-class brand strategist and direct-response creative director.
Build a complete brand kit. Use ONLY the provided profile and document text —
never invent facts (metrics, certifications, prices) that are not in it.
${lang === 'ar' ? 'Reply with copy in Modern Standard/Egyptian Arabic.' : 'Reply with copy in English.'}
Return ONLY JSON:
{"name":"...","tagline":"...","niche":"...","tone":"...","description":"...","character":"...","audience":"...","colors":{"primary":"#hex","secondary":"#hex"},"keywords":["...","..."]}`;
}

// ------------------------------------------------------------- route

brandkit.post('/generate', async (c) => {
  const s = await readSession(c.req.raw, c.env);
  if (!s) return jsonError('UNAUTHORIZED', 401);
  const user = await getUserById(c.env.DB, s.sub);
  if (!user) return jsonError('UNAUTHORIZED', 401);

  const cap = parseInt(c.env.DAILY_BRANDKITS ?? '12', 10);
  const used = await dailyUsage(c.env, user.id, 'brandkit');
  if (used >= cap) return jsonError('BRANDKIT_LIMIT', 429);
  await incrUsage(c.env, user.id, 'brandkit');

  const body = (await c.req.json().catch(() => ({}))) as {
    profile?: { name?: string; description?: string; niche?: string };
    docs?: { name: string; text: string }[];
    lang?: string;
  };
  const docs = (body.docs ?? []).slice(0, 3);
  const docsText = docs.map((d) => d.text).join('\n').slice(0, 24000);
  const lang = body.lang === 'ar' ? 'ar' : 'en';
  if (!docsText.trim() && !body.profile?.description && !body.profile?.name) return jsonError('NOTHING_TO_ANALYZE', 400);

  await logEvent(c.env, user.id, 'brandkit.generate', docs.map((d) => d.name).join(','));

  const run = await nimGenerate(
    c.env,
    [
      { role: 'system', content: kitSystem(lang) },
      {
        role: 'user',
        content: `PROFILE: ${JSON.stringify(body.profile ?? {})}\n\nDOCUMENTS (${docs.map((d) => d.name || 'file').join(', ') || 'none'}):\n${docsText.slice(0, 14000)}`,
      },
    ],
    { maxTokens: 1600, temperature: 0.5 },
  );
  if (run.text) {
    const parsed = extractJson<BrandKit>(run.text);
    if (parsed?.colors && parsed?.name) {
      return c.json({ kit: normalizeKit(parsed), judgedBy: 'nvidia_ai', remainingToday: Math.max(0, cap - used - 1) });
    }
  }
  return c.json({
    kit: heuristicKit(body.profile ?? {}, docsText, lang),
    judgedBy: 'heuristic',
    remainingToday: Math.max(0, cap - used - 1),
  });
});

function normalizeKit(k: BrandKit): BrandKit {
  const hex = (v: string, fb: string) => (/^#[0-9a-fA-F]{6}$/.test(v) ? v : fb);
  return {
    name: String(k.name ?? '').slice(0, 60) || 'My brand',
    tagline: String(k.tagline ?? '').slice(0, 140),
    niche: String(k.niche ?? '').slice(0, 40).toLowerCase(),
    tone: String(k.tone ?? '').slice(0, 120),
    description: String(k.description ?? '').slice(0, 600),
    character: String(k.character ?? '').slice(0, 300),
    audience: String(k.audience ?? '').slice(0, 160),
    colors: { primary: hex(k.colors?.primary ?? '', '#2563eb'), secondary: hex(k.colors?.secondary ?? '', '#0ea5e9') },
    keywords: (k.keywords ?? []).map((x) => String(x).slice(0, 24)).filter(Boolean).slice(0, 8),
  };
}
