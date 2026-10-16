// Powered by OnSpace.AI
// Deterministic, niche-aware mock data generation for competitor posts & META ads.
// When EXPO_PUBLIC_YOUTUBE_API_KEY is set, platform='youtube' pulls REAL channel data
// via YouTube Data API v3 (see services/aiService.ts) instead of mock data.
import { ContentTypeKey, MediaItem, PlatformKey, SourceKey } from '@/types';
import { fetchYouTubeCompetitor } from './aiService';
import { youtubeToMediaItem } from './youtubeService';

// --- Deterministic RNG helpers (stable results per input) ---
function hashStr(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number) {
  let a = seed;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(arr: T[], rnd: () => number): T {
  return arr[Math.floor(rnd() * arr.length) % arr.length];
}

function pickInt(min: number, max: number, rnd: () => number): number {
  return Math.floor(min + rnd() * (max - min + 1));
}

// --- Content type metadata (shared with analysis + cards) ---
export const CONTENT_TYPE_META: Record<ContentTypeKey, { label: string; note: string }> = {
  educational: { label: 'تعليمي', note: 'يشرح خطوات أو معلومة عملية بشكل مباشر' },
  listicle: { label: 'قائمة سريعة', note: 'نقاط مرقّمة سهلة الحفظ والمتابعة' },
  sales: { label: 'بيعي / عرض منتج', note: 'يعرض منتجًا أو خدمة ويحفّز الشراء' },
  story: { label: 'قصة / تجربة', note: 'سرد تجربة شخصية بنهاية ملهمة' },
  entertain: { label: 'ترفيهي', note: 'يعتمد على المتعة وسرعة الإيقاع' },
  compare: { label: 'مقارنة', note: 'يوازن بين خيارين أو أكثر ويعطي حكمًا' },
  trend: { label: 'ترند / تحدي', note: 'يركب صيغة رائجة حاليًا ويضيف لمسته' },
  testimonial: { label: 'شهادة عميل', note: 'رأي أو نتيجة حقيقية من عميل' },
};

const CONTENT_KEYS: ContentTypeKey[] = [
  'educational',
  'listicle',
  'sales',
  'story',
  'entertain',
  'compare',
  'trend',
  'testimonial',
];

// --- Niche-aware templates (title varies by content type for relevance) ---
const TITLE_TEMPLATES: Record<ContentTypeKey, string[]> = {
  educational: [
    'ازاي تبدأ في {niche} من الصفر',
    'شرح {niche} خطوة بخطوة للمبتدئين',
    'الطريقة الصح عشان تحترف {niche}',
    'أساسيات {niche} في {n} دقايق',
    'دليلك الكامل في {niche} لسنة 2026',
    'لو لسه بتبدأ في {niche} شوف ده الأول',
  ],
  listicle: [
    'أفضل {n} نصايح في {niche}',
    '{n} أخطاء بتضيّع مجهودك في {niche}',
    '{n} أدوات هتغيّر شغلك في {niche}',
    '{n} أسرار محدش هيقولك عليها في {niche}',
    '{n} حاجات نفسي أعرفها بدري في {niche}',
    '{n} أفكار محتوى ناجحة في {niche}',
  ],
  sales: [
    'ليه {niche} بتاعنا مختلف عن أي حد',
    'المنتج ده هيحل مشكلتك في {niche}',
    'قبل ما تشتري أي حاجة في {niche} شوف ده',
    'العرض ده في {niche} مش هيتكرر',
    'جرّبنا {niche} لمدة شهر.. النتيجة هنا',
  ],
  story: [
    'قصتي مع {niche} من الفشل للنجاح',
    'اليوم اللي غيّر مشواري في {niche}',
    'ندمت إني دخلت {niche}؟ الحقيقة هنا',
    'إزاي {niche} غيّرت حياتي في سنة',
  ],
  entertain: [
    'لما تجرّب {niche} لأول مرة',
    'الفرق بين المبتدئ والمحترف في {niche}',
    'توقعات {niche} مقابل الواقع',
    'تحدي {niche} في {n} ثواني',
  ],
  compare: [
    'مقارنة: أشهر خيارات {niche}',
    '{niche} الغالي ولا الرخيص؟ الحقيقة',
    'قارنّا {n} أنواع في {niche} والفائز هو',
    'إيه أحسن اختيار في {niche} ليك؟',
  ],
  trend: [
    'الترند ده في {niche} كسر الدنيا',
    'كل الناس بتعمل ده في {niche} دلوقتي',
    'جرّبت أشهر ترند في {niche}',
    'الصيغة اللي بتفيرال في {niche}',
  ],
  testimonial: [
    'رأي عميل بعد ما جرّب {niche}',
    'النتيجة بعد {n} أيام من {niche}',
    'قالوا إيه عن تجربتهم مع {niche}',
    'شهادة حقيقية في {niche}',
  ],
};

const HOOK_TEMPLATES: string[] = [
  'استنى! لو بتهتم بـ{niche} الفيديو ده ليك',
  'الحاجة اللي محدش بيقولها عن {niche}',
  'في {n} ثواني هغيّر نظرتك لـ{niche}',
  'لو بتعمل كده في {niche}.. بتضيّع فلوسك',
  'السر اللي محترفين {niche} بيخبّوه',
  'خطأ بيعمله 90% في {niche} من غير ما ياخدوا بالهم',
  'ماتبدأش في {niche} قبل ما تشوف ده',
  'الفرق بين اللي بينجح واللي بيفشل في {niche}',
  'ده اللي حصل لما جرّبت {niche} بجد',
  '3 ثواني هتخليك تعيد التفكير في {niche}',
  'بطّل تصدّق الكلام ده عن {niche}',
  'أغرب حاجة اكتشفتها في {niche}',
  'الطريقة السهلة اللي محدش قالك عليها في {niche}',
  'قبل ما تصرف جنيه في {niche} اسمع ده',
  'جمهورك بيسألك عن ده كتير في {niche}',
  'الخدعة البسيطة دي في {niche} غيّرت النتيجة',
  'ليه {niche} بتاعك مش بيجيب نتيجة؟',
  'دي أكتر غلطة متكررة في {niche}',
];

const CAPTION_TEMPLATES: string[] = [
  'شرح مبسّط لـ{niche}.. احفظ البوست عشان ترجعله',
  'محتوى قيمة عن {niche}، تابع لو حابب المزيد',
  'جرّب ده في {niche} وقولّي رأيك في الكومنتات',
  'خطوة بخطوة في {niche} من غير تعقيد',
  'أكتر سؤال بيتسألي في {niche}.. الإجابة هنا',
  'قبل وبعد في {niche}.. الفرق واضح',
  'شير لحد محتاج يعرف ده في {niche}',
  'ابدأ صح في {niche} من أول يوم',
];

const NUMBERS = [3, 5, 7, 9, 10, 12];

function fill(tpl: string, niche: string, rnd: () => number): string {
  return tpl.replace(/\{niche\}/g, niche).replace(/\{n\}/g, String(pick(NUMBERS, rnd)));
}

function thumb(seed: string, w: number, h: number) {
  return `https://picsum.photos/seed/${encodeURIComponent(seed)}/${w}/${h}`;
}

const VIDEO_HEAVY: ContentTypeKey[] = ['entertain', 'story', 'trend', 'testimonial'];

function normalizeNiche(input: string): string {
  const n = (input || '').trim();
  return n.length ? n : 'المحتوى';
}

function buildItem(
  source: SourceKey,
  seedBase: string,
  index: number,
  author: string,
  niche: string,
): MediaItem {
  const rnd = mulberry32(hashStr(`${seedBase}-${index}`));
  const contentType = CONTENT_KEYS[pickInt(0, CONTENT_KEYS.length - 1, rnd)];

  const isVideo =
    source === 'youtube' ? true : VIDEO_HEAVY.includes(contentType) ? rnd() > 0.15 : rnd() > 0.45;

  const baseViews = Math.floor(3000 + rnd() * 4_200_000);
  const engage = 0.015 + rnd() * 0.14;
  const likes = Math.floor(baseViews * engage);
  const comments = Math.floor(likes * (0.02 + rnd() * 0.12));
  const shares = Math.floor(likes * (0.03 + rnd() * 0.18));
  const saves = Math.floor(likes * (0.05 + rnd() * 0.24));
  const daysAgo = pickInt(1, 130, rnd);
  const published = new Date(Date.now() - daysAgo * 86400000).toISOString();

  const title = fill(pick(TITLE_TEMPLATES[contentType], rnd), niche, rnd);
  const hook = fill(pick(HOOK_TEMPLATES, rnd), niche, rnd);
  const caption = fill(pick(CAPTION_TEMPLATES, rnd), niche, rnd);

  return {
    id: `${source}_${hashStr(`${seedBase}-${index}`)}`,
    source,
    type: isVideo ? 'video' : 'image',
    contentType,
    thumbnail: thumb(`${seedBase}${index}`, 400, isVideo ? 640 : 400),
    title,
    author,
    caption,
    hook,
    niche,
    metrics: { views: baseViews, likes, comments, shares, saves },
    publishedAt: published,
  };
}

export function analyzeCompetitor(
  platform: PlatformKey,
  url: string,
  niche = '',
  count = 100,
): MediaItem[] {
  const clean = (url || 'demo').trim().toLowerCase();
  const handle = clean.replace(/https?:\/\//, '').split('/').filter(Boolean).pop() || 'competitor';
  const author = `@${handle.replace(/[^a-z0-9_.]/gi, '') || 'competitor'}`;
  const theNiche = normalizeNiche(niche);
  const seedBase = `${platform}-${clean}-${theNiche}`;
  return Array.from({ length: count }, (_, i) => buildItem(platform, seedBase, i, author, theNiche));
}

// --- META ads (Facebook + Instagram placements) ---
const AD_BRANDS = ['Aura', 'Nova', 'Peak', 'Luxe', 'Prime', 'Bloom', 'Vibe', 'Core', 'Zen', 'Glow'];

export const AD_PLACEMENT_FAMILIES = {
  instagram: ['إنستغرام', 'ريلز', 'ستوري'],
  facebook: ['فيسبوك', 'ماسنجر'],
};

function buildPlacements(rnd: () => number): string[] {
  const r = rnd();
  const igCount = pickInt(1, AD_PLACEMENT_FAMILIES.instagram.length, rnd);
  const fbCount = pickInt(1, AD_PLACEMENT_FAMILIES.facebook.length, rnd);
  const ig = [...AD_PLACEMENT_FAMILIES.instagram].slice(0, igCount);
  const fb = [...AD_PLACEMENT_FAMILIES.facebook].slice(0, fbCount);
  if (r < 0.4) return ig; // instagram only
  if (r < 0.68) return fb; // facebook only
  return [...ig, ...fb]; // both
}

export function isInstagramAd(item: MediaItem): boolean {
  return !!item.adPlacements?.some((p) => AD_PLACEMENT_FAMILIES.instagram.includes(p));
}

export function isFacebookAd(item: MediaItem): boolean {
  return !!item.adPlacements?.some((p) => AD_PLACEMENT_FAMILIES.facebook.includes(p));
}

export function searchAds(keyword: string, count = 48): MediaItem[] {
  const kw = normalizeNiche(keyword);
  const seedBase = `meta-${kw.toLowerCase()}`;
  return Array.from({ length: count }, (_, i) => {
    const rnd = mulberry32(hashStr(`${seedBase}-${i}`));
    const brand = pick(AD_BRANDS, rnd);
    const item = buildItem('meta', seedBase, i, `${brand} · ${kw}`, kw);

    // Logical ad dates: launch date == now - ageDays.
    const ageDays = pickInt(5, 300, rnd);
    item.publishedAt = new Date(Date.now() - ageDays * 86400000).toISOString();
    const active = rnd() > 0.35;
    item.adActive = active;
    // Running duration: active => since launch; inactive => ran a while then stopped.
    item.adRunningDays = active ? ageDays : pickInt(3, Math.max(4, ageDays), rnd);
    item.adPlacements = buildPlacements(rnd);
    return item;
  });
}

/**
 * نسخة غير متزامنة من analyzeCompetitor: لمنصة YouTube، تحاول جلب بيانات حقيقية من
 * YouTube Data API v3. عند غياب المفتاح أو فشل الجلب ترجع null ليستخدم المتصل بيانات المحاكاة.
 */
export async function analyzeCompetitorReal(
  platform: PlatformKey,
  url: string,
  niche = '',
  count = 30,
): Promise<{ items: MediaItem[]; real: boolean; error?: string } | null> {
  if (platform !== 'youtube') return null; // TikTok/Instagram ليست مدعومة عبر API عام
  const res = await fetchYouTubeCompetitor(url, count);
  if (!res) return null; // مفتاح مفقود أو فشل الشبكة
  if (!res.videos.length) return { items: [], real: true, error: 'القناة موجودة لكن بلا فيديوهات عامة' };
  const items = res.videos.map((v) => youtubeToMediaItem(v, niche || res.channel.title));
  return { items, real: true };
}

export const sortLabels: Record<string, string> = {
  top: 'الأشهر (تفاعل)',
  views_desc: 'المشاهدات: الأعلى',
  views_asc: 'المشاهدات: الأقل',
};
