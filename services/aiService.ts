// Powered by OnSpace.AI
// طبقة الخدمات الخارجية:
// 1) Gemini API (Google AI Studio) لتحليل النصوص والسكربتات — REST مباشر بدون SDK.
// 2) YouTube Data API v3 — REST مباشر بمفتاح API.
//
// قواعد محرك الدقة:
// - مفتاح مفقود ≠ فشل: نرجع null ونعرض للمستخدم أن الميزة تحتاج مفتاح.
// - كل نتيجة AI تُعامل كمصدر 'ai_analysis' ودرجة ثقة منخفضة حتى يتحقق منها المستخدم.
// - لا نختلق أي رقم: إن لم يرد من AI نرجع غير متاح أو نستخدم بديلًا محليًا مُعلن.

const GEMINI_KEY = process.env.EXPO_PUBLIC_GEMINI_API_KEY || '';
// سلسلة نماذج: إن فشل الأول (إزالة/ضغط) ننجح بالتالي تلقائيًا.
// 'gemini-flash-latest' اسم مستعار تشير دائمًا لأحدث إصدار flash مستقر.
const GEMINI_MODEL_OVERRIDE = process.env.EXPO_PUBLIC_GEMINI_MODEL || '';
const GEMINI_MODELS = [
  ...(GEMINI_MODEL_OVERRIDE ? [GEMINI_MODEL_OVERRIDE] : []),
  'gemini-flash-latest', // أحدث flash مستقر
  'gemini-3.5-flash-lite', // تم التحقق من عمله بنجاح
  'gemini-3.1-flash-lite',
];
const YT_KEY = process.env.EXPO_PUBLIC_YOUTUBE_API_KEY || '';

const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta';
const YT_BASE = 'https://www.googleapis.com/youtube/v3';

export function aiStatus() {
  return {
    geminiConfigured: GEMINI_KEY.length > 0,
    youtubeConfigured: YT_KEY.length > 0,
  };
}

// ------------------------------------------------------------------
// Gemini (تحليل النصوص)
// ------------------------------------------------------------------

interface GeminiCandidate {
  content?: { parts?: { text?: string }[] };
}

/**
 * يستدعي Gemini بنموذج prompt ويعيد النص الخام أو null عند غياب المفتاح/الفشل.
 * تجاهل الأخطاء المتوقعة (مفتاح مفقود، شبكة، رد غير صالح) — المتصل يعرض بديلًا مُعلنًا.
 */
export async function geminiGenerate(prompt: string): Promise<string | null> {
  if (!GEMINI_KEY) return null;
  for (const model of GEMINI_MODELS) {
    try {
      const res = await fetch(
        `${GEMINI_BASE}/models/${model}:generateContent?key=${GEMINI_KEY}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.4, maxOutputTokens: 8192 },
          }),
        },
      );
      // 503/429: النموذج مضغوط أو تجاوزنا الحصة — نجرب التالي في السلسلة
      if (res.status === 503 || res.status === 429) continue;
      if (!res.ok) continue;
      const data = (await res.json()) as { candidates?: GeminiCandidate[] };
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (typeof text === 'string' && text.trim()) return text;
    } catch {
      // شبكة/استجابة غير صالحة — نجرب النموذج التالي
    }
  }
  return null;
}

/** يستخرج أول كائن JSON من رد Gemini (يتسامح مع أسوار ```json) */
export function extractJson<T>(raw: string): T | null {
  const cleaned = raw.replace(/```json/gi, '```').trim();
  const start = cleaned.indexOf('{');
  const last = cleaned.lastIndexOf('}');
  if (start === -1 || last <= start) return null;
  try {
    return JSON.parse(cleaned.slice(start, last + 1)) as T;
  } catch {
    return null;
  }
}

// ------------------------------------------------------------------
// YouTube Data API v3
// ------------------------------------------------------------------

export interface YouTubeVideoStats {
  id: string;
  title: string;
  description: string;
  channelTitle: string;
  publishedAt: string; // ISO
  thumbnail: string;
  viewCount: number | null;
  likeCount: number | null;
  commentCount: number | null;
  /** YouTube لا يعرض مشاركات/حفظ عبر API — نستخدم UNAVAILABLE لاحقًا */
}

export interface YouTubeChannelInfo {
  id: string;
  title: string;
  thumbnail: string;
  subscriberCount: number | null;
  videoCount: number | null;
}

function intOrNull(v: unknown): number | null {
  const n = typeof v === 'string' ? parseInt(v, 10) : typeof v === 'number' ? v : NaN;
  return Number.isFinite(n) ? n : null;
}

/** يستخرج معرف القناة من رابط (channel/UC..., @handle، /c/name، /user/name) */
export function parseYouTubeInput(input: string): { type: 'id' | 'handle' | 'search'; value: string } {
  const s = (input || '').trim();
  if (!s) return { type: 'search', value: '' };
  // رابط كامل؟
  const m = s.match(/youtube\.com\/(?:channel\/)?(@[\w\-\u0600-\u06FF.]+|channel\/(UC[\w-]+)|c\/([\w\-\u0600-\u06FF.]+)|user\/([\w\-\u0600-\u06FF.]+))/i)
    || s.match(/^@([\w\-\u0600-\u06FF.]+)$/);
  if (m) {
    if (m[2]) return { type: 'id', value: m[2] };
    if (m[1]) return { type: 'handle', value: m[1].replace(/^@/, '') };
    if (m[3] || m[4]) return { type: 'search', value: m[3] || m[4] };
  }
  // معرف قناة صريح؟
  if (/^UC[\w-]{20,}$/.test(s)) return { type: 'id', value: s };
  return { type: 'search', value: s.replace(/^@/, '') };
}

/** يحل اسم/رابط إلى قناة عبر search API (1 وحدة) */
async function findChannelId(input: string): Promise<string | null> {
  const parsed = parseYouTubeInput(input);
  if (parsed.type === 'id') return parsed.value;
  if (parsed.type === 'handle' && YT_KEY) {
    // للمقابض @ نستخدم search (forHandle غير متاح في v3 القياسي بشكل موثوق)
  }
  if (!parsed.value) return null;
  const q = encodeURIComponent(parsed.value);
  try {
    const res = await fetch(`${YT_BASE}/search?part=snippet&type=channel&maxResults=1&q=${q}&key=${YT_KEY}`);
    if (!res.ok) return null;
    const data = (await res.json()) as { items?: { snippet?: { channelId?: string } }[] };
    return data.items?.[0]?.snippet?.channelId ?? null;
  } catch {
    return null;
  }
}

/** معلومات القناة (1 وحدة) */
export async function fetchChannelInfo(channelId: string): Promise<YouTubeChannelInfo | null> {
  if (!YT_KEY || !channelId) return null;
  try {
    const res = await fetch(
      `${YT_BASE}/channels?part=snippet,statistics&id=${encodeURIComponent(channelId)}&key=${YT_KEY}`,
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      items?: {
        id: string;
        snippet?: { title?: string; thumbnails?: { medium?: { url?: string } } };
        statistics?: { subscriberCount?: string; videoCount?: string };
      }[];
    };
    const c = data.items?.[0];
    if (!c) return null;
    return {
      id: c.id,
      title: c.snippet?.title ?? 'قناة',
      thumbnail: c.snippet?.thumbnails?.medium?.url ?? '',
      subscriberCount: intOrNull(c.statistics?.subscriberCount),
      videoCount: intOrNull(c.statistics?.videoCount),
    };
  } catch {
    return null;
  }
}

/**
 * يجلب أحدث فيديوهات القناة بإحصائياتها الحقيقية.
 * 3 استدعاءات: search (50 id) → channels? لا حاجة → videos?stats (بعد استخراج الـ ids من search snippet).
 * ملاحظة: search لا يعيد الإحصائيات، لذا نجلب الـ ids ثم videos?part=snippet,statistics.
 */
export async function fetchChannelVideos(channelId: string, max = 30): Promise<YouTubeVideoStats[]> {
  if (!YT_KEY || !channelId) return [];
  try {
    // 1) ids أحدث الفيديوهات
    const searchUrl = `${YT_BASE}/search?part=snippet&channelId=${encodeURIComponent(channelId)}&order=date&type=video&maxResults=${Math.min(50, max)}&key=${YT_KEY}`;
    const sRes = await fetch(searchUrl);
    if (!sRes.ok) return [];
    const sData = (await sRes.json()) as { items?: { id?: { videoId?: string } }[] };
    const ids = (sData.items ?? []).map((i) => i.id?.videoId).filter((v): v is string => !!v);
    if (!ids.length) return [];

    // 2) إحصائيات + تفاصيل
    const vRes = await fetch(`${YT_BASE}/videos?part=snippet,statistics&id=${ids.join(',')}&key=${YT_KEY}`);
    if (!vRes.ok) return [];
    const vData = (await vRes.json()) as {
      items?: {
        id: string;
        snippet?: {
          title?: string;
          description?: string;
          channelTitle?: string;
          publishedAt?: string;
          thumbnails?: { medium?: { url?: string }; high?: { url?: string } };
        };
        statistics?: { viewCount?: string; likeCount?: string; commentCount?: string };
      }[];
    };

    return (vData.items ?? []).map((v) => ({
      id: v.id,
      title: v.snippet?.title ?? 'بدون عنوان',
      description: v.snippet?.description ?? '',
      channelTitle: v.snippet?.channelTitle ?? '',
      publishedAt: v.snippet?.publishedAt ?? new Date().toISOString(),
      thumbnail: v.snippet?.thumbnails?.high?.url ?? v.snippet?.thumbnails?.medium?.url ?? '',
      viewCount: intOrNull(v.statistics?.viewCount),
      likeCount: intOrNull(v.statistics?.likeCount),
      commentCount: intOrNull(v.statistics?.commentCount),
    }));
  } catch {
    return [];
  }
}

/** نقطة دخول واحدة: من اسم/رابط إلى فيديوهات القناة (أو null عند غياب المفتاح) */
export async function fetchYouTubeCompetitor(
  input: string,
  max = 30,
): Promise<{ channel: YouTubeChannelInfo; videos: YouTubeVideoStats[] } | null> {
  if (!YT_KEY) return null;
  const channelId = await findChannelId(input);
  if (!channelId) return null;
  const [channel, videos] = await Promise.all([fetchChannelInfo(channelId), fetchChannelVideos(channelId, max)]);
  if (!channel) return null;
  return { channel, videos };
}
