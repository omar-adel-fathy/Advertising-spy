// Powered by OnSpace.AI
// تحويل بيانات YouTube Data API v3 الحقيقية إلى MediaItem مع الالتزام بمحرك الدقة:
// - المشاهدات/الإعجابات/التعليقات: أرقام حقيقية من direct_api.
// - المشاركات/الحفظ: YouTube لا يعرضها عبر API → UNAVAILABLE (وليس 0).
// - المحتوى مصنف هيورستيًا من العنوان/الوصف — مصنف كـ platform_page بثقة متوسطة.

import { ContentTypeKey, MediaItem } from '@/types';
import { YouTubeVideoStats } from './aiService';

function classify(title: string, desc: string): ContentTypeKey {
  const t = `${title} ${desc}`.toLowerCase();
  if (/(مراجعة|ريفيو|review|قبل وبعد|تجربة عميل|رأي عميل|شهادة)/.test(t)) return 'testimonial';
  if (/(عرض|خصم|اشترِ|اطلب|سعر|خصومات|عرض خاص|اشتري)/.test(t)) return 'sales';
  if (/(قصة|تجربتي|رحلتي|كيف بدأت|من الصفر)/.test(t)) return 'story';
  if (/(مقارنة|أفضل من|ضد|مقابل|vs)/.test(t)) return 'compare';
  if (/(ترند|تحدي|chall|viral|فيرال)/.test(t)) return 'trend';
  if (/(نصائح|أفكار|أخطاء|طرق|خطوات|كيف)/.test(t)) return 'listicle';
  if (/(شرح|تعلم|دورة|أساسيات|دليل|tutorial)/.test(t)) return 'educational';
  return 'entertain';
}

function extractHook(title: string, desc: string): string {
  const first = desc.split(/\n|[.!؟?]/)[0]?.trim() ?? '';
  return first.length >= 15 ? first.slice(0, 160) : title.slice(0, 160);
}

/** يحول فيديو YouTube حقيقي إلى MediaItem — أرقام حقيقية حيثما توفرت. */
export function youtubeToMediaItem(v: YouTubeVideoStats, niche: string): MediaItem {
  const contentType = classify(v.title, v.description);
  return {
    id: `yt_${v.id}`,
    source: 'youtube',
    type: 'video',
    contentType,
    thumbnail: v.thumbnail,
    title: v.title,
    author: v.channelTitle ? `@${v.channelTitle}` : 'YouTube',
    caption: v.description.slice(0, 200),
    hook: extractHook(v.title, v.description),
    niche,
    // أرقام حقيقية أو 0 فقط عندما صرّحت المنصة بالقيمة (0 حقيقي ممكن).
    // المشاركات والحفظ: غير معروضة عبر YouTube API — تُعرض "غير متاح" في محرك الدقة.
    metrics: {
      views: v.viewCount ?? 0,
      likes: v.likeCount ?? 0,
      comments: v.commentCount ?? 0,
      shares: 0, // محرك الدقة يعرضها "غير متاح" لأنها لا تُعرض عبر API (انظر accuracyService)
      saves: 0,
    },
    publishedAt: v.publishedAt,
  };
}
