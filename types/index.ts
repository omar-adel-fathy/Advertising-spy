// Powered by OnSpace.AI

export type PlatformKey = 'tiktok' | 'instagram' | 'youtube';
export type SourceKey = PlatformKey | 'meta';
export type MediaType = 'video' | 'image';

export type ContentTypeKey =
  | 'educational'
  | 'listicle'
  | 'sales'
  | 'story'
  | 'entertain'
  | 'compare'
  | 'trend'
  | 'testimonial';

export interface MediaMetrics {
  views: number;
  likes: number;
  comments: number;
  shares: number;
  saves: number;
}

export interface MediaItem {
  id: string;
  source: SourceKey;
  type: MediaType;
  contentType: ContentTypeKey;
  thumbnail: string;
  title: string;
  author: string;
  caption: string;
  hook: string;
  niche: string;
  metrics: MediaMetrics;
  publishedAt: string; // ISO date (post date, or ad launch date)
  // Ads-only fields
  adActive?: boolean;
  adRunningDays?: number;
  adPlacements?: string[];
}

export interface AnalysisStep {
  step: string;
  label: string;
  detail: string;
}

// --- محرك الدقة (Accuracy Engine) ---
// "غير متاح" value: يُميّز تمامًا بين "قيمة صفر" و"القيمة غير معروضة أصلاً".
export const UNAVAILABLE = 'غير متاح';
export type Unavailable = typeof UNAVAILABLE;

/** درجة الثقة في النتيجة */
export type Confidence = 'high' | 'medium' | 'low';

export type MetricSource =
  | 'direct_api' // من المنصة مباشرة (أعلى ثقة)
  | 'platform_page' // من صفحة المنصة المعروضة للعموم
  | 'derived' // محسوب من أرقام موجودة (نسبة، متوسط...)
  | 'estimated'; // تقدير بحاجة لتحقق بشري

export interface Fact<T = number | string> {
  /** القيمة أو UNAVAILABLE إن كانت غير معروضة — لا يُستخدم 0 كبديل لغير المتاح */
  value: T | Unavailable;
  /** مصدر القيمة */
  source: MetricSource;
  /** وصف مختصر للمصدر يظهر للمستخدم */
  sourceLabel: string;
  /** درجة الثقة */
  confidence: 'high' | 'medium' | 'low';
  /** تاريخ/لحظة جمع القيمة (ISO) */
  collectedAt?: string;
}

export interface AnalysisResult {
  score: number; // 0 - 100
  grade: string;
  contentType: string;
  contentTypeNote: string;
  hookType: string;
  hookText: string;
  hookOpener: string; // كيف بدأ ليشد المشاهد
  signals: string[]; // إشارات قد تفسر الأداء (ليست أسباب نجاح مؤكدة)
  structure: AnalysisStep[];
  pros: string[]; // نقاط القوة
  cons: string[]; // نقاط الضعف
  objections: string[]; // اعتراضات لا يعالجها
  whatToLearn: string[]; // ما يمكن تعلمه
  howToCompete: string[]; // كيف تنافسه وتكسب وتوصل لجمهور أكبر
  recommendation: string;
  breakdown: { label: string; value: number }[];
  /** حقول محرك الدقة: كل رقم بمصدر ودرجة ثقة */
  facts: {
    views: Fact;
    likes: Fact;
    comments: Fact;
    shares: Fact;
    saves: Fact;
    engagementRate: Fact;
  };
}

export interface Brand {
  name: string;
  description: string;
  niche: string;
  tone: string;
  primaryColor: string;
  accentColor: string;
}

export interface RemixResult {
  hook: string;
  script: string[];
  cta: string;
  tips: string[];
}

export type SortKey = 'top' | 'views_desc' | 'views_asc';

// --- مكتبة الهوكات المفضلة ---
export interface SavedHook {
  id: string;
  text: string;
  hookType: string;
  source: SourceKey;
  author: string;
  savedAt: string; // ISO
  note?: string;
}

// --- مقارنة الحسابات ---
export interface AccountStats {
  handle: string;
  platform: PlatformKey;
  postCount: number;
  avgScore: number; // متوسط Score
  avgEngagementRate: number; // نسبة مئوية 0-100
  topHooks: { text: string; score: number }[]; // أفضل الهوكات
  totalViews: number;
}

// --- المصادقة والتجربة المجانية ---
export type AuthMethod = 'google' | 'email';

export interface TrialInfo {
  /** وقت بداية التجربة المجانية (ISO) */
  startedAt: string;
  /** وقت انتهاء التجربة (ISO) — بعد 24 ساعة */
  expiresAt: string;
}

// --- تحليل النصوص والسكربتات بالذكاء الاصطناعي (Gemini API) ---

/** حالة اتصال خدمات AI — تظهر للمستخدم بشفافية */
export interface AIStatus {
  /** هل مفتاح Gemini متوفر في البيئة؟ */
  geminiConfigured: boolean;
  /** هل مفتاح YouTube Data API v3 متوفر؟ */
  youtubeConfigured: boolean;
}

/** مصدر أي حكم نصي في تحليل السكربت */
export type JudgmentSource = 'gemini_ai' | 'heuristic';

export interface ScriptAnalysis {
  /** درجة إجمالية 0-100 (من AI أو هيورستك — بالمصدر) */
  score: number;
  /** حكم AI (تقدير بحاجة لتحقق) */
  grade: string;
  contentType: string;
  hookType: string;
  hookText: string;
  hookOpener: string;
  /** إشارات AI لتفسير الأداء المتوقع — ليست أسباب نجاح مؤكدة */
  signals: string[];
  structure: AnalysisStep[];
  pros: string[];
  cons: string[];
  /** اعتراضات لا يعالجها النص */
  objections: string[];
  whatToLearn: string[];
  howToCompete: string[];
  recommendation: string;
  /** مصدر الحكم: AI حقيقي أم قواعد هيورستك محلية */
  judgedBy: JudgmentSource;
  /** ملاحظة شفافية لعرضها للمستخدم */
  sourceNote: string;
}
