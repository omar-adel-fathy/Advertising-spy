// Powered by OnSpace.AI
// محرك الدقة (Accuracy Engine)
// قواعد صارمة:
// 1) ممنوع اختراع أي رقم — كل قيمة إما من مصدر معلن أو "غير متاح".
// 2) كل نتيجة تحمل مصدرًا ودرجة ثقة.
// 3) "غير متاح" منفصلة تمامًا عن الصفر (0 قيمة معروومة، غير متاح تعني لا توجد بيانات).

import { AnalysisResult, Confidence, Fact, MediaItem, MetricSource, UNAVAILABLE } from '@/types';

export const SOURCE_LABELS: Record<MetricSource, string> = {
  direct_api: 'واجهة المنصة مباشرة',
  platform_page: 'صفحة المنصة المعروضة للعموم',
  derived: 'محسوب من أرقام معروضة',
  estimated: 'تقدير بحاجة لتحقق',
};

export const CONFIDENCE_LABELS: Record<Confidence, string> = {
  high: 'ثقة عالية',
  medium: 'ثقة متوسطة',
  low: 'ثقة منخفضة',
};

export const CONFIDENCE_COLORS: Record<Confidence, string> = {
  high: '#19C3B1',
  medium: '#E6B54A',
  low: '#E5484D',
};

/**
 * يبني Fact لأي مقياس معروض على المنصة.
 * في وضع العرض التجريبي (demo) نكشف بوضوح أن الأرقام محاكاة ودرجة ثقتها منخفضة،
 * وعند ربط مصدر حقيقي (API) يُستبدل المصدر بـ direct_api وثقة عالية — بدون تغيير الشكل.
 */
function factFromDisplay(
  value: number | null,
  source: MetricSource,
  demo: boolean,
): Fact {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return {
      value: UNAVAILABLE,
      source: 'platform_page',
      sourceLabel: 'القيمة غير معروضة على المنصة',
      confidence: 'low',
      collectedAt: new Date().toISOString(),
    };
  }
  return {
    value,
    source: demo ? 'estimated' : source,
    sourceLabel: demo ? 'بيانات عرض تجريبية — ليست من منصة حقيقية' : SOURCE_LABELS[source],
    confidence: demo ? 'low' : source === 'direct_api' ? 'high' : source === 'estimated' ? 'low' : 'medium',
    collectedAt: new Date().toISOString(),
  };
}

function engagementRate(m: MediaItem['metrics']): number | null {
  if (!m.views || m.views <= 0) return null; // لا نستخدم 0 كبديل — ببساطة غير محسوبة
  const rate = ((m.likes + m.comments + m.shares + m.saves) / m.views) * 100;
  return Math.round(rate * 10) / 10;
}

/**
 * يولد حقول محرك الدقة لعنصر واحد.
 * - demo=false: بيانات حقيقية من YouTube Data API v3 (مصدر direct_api وثقة عالية).
 * - demo=true (الافتراضي): بيانات محاكاة — مصدر estimated وثقة منخفضة.
 * - المشاركات والحفظ على YouTube غير معروضة عبر API → "غير متاح" وليس 0.
 */
export function factsFor(item: MediaItem, demo = true): AnalysisResult['facts'] {
  const real = !demo;
  const src: MetricSource = real ? 'direct_api' : 'platform_page';
  const er = engagementRate(item.metrics);
  return {
    views: factFromDisplay(item.metrics.views ?? null, src, demo),
    likes: factFromDisplay(item.metrics.likes ?? null, src, demo),
    comments: factFromDisplay(item.metrics.comments ?? null, src, demo),
    // YouTube API لا يعرض مشاركات/حفظ — نعرض "غير متاح" بوضوح وليس صفرًا.
    shares: real
      ? {
          value: UNAVAILABLE,
          source: 'platform_page',
          sourceLabel: 'غير معروضة عبر YouTube API',
          confidence: 'low',
          collectedAt: new Date().toISOString(),
        }
      : factFromDisplay(item.metrics.shares ?? null, src, demo),
    saves: real
      ? {
          value: UNAVAILABLE,
          source: 'platform_page',
          sourceLabel: 'غير معروضة عبر YouTube API',
          confidence: 'low',
          collectedAt: new Date().toISOString(),
        }
      : factFromDisplay(item.metrics.saves ?? null, src, demo),
    engagementRate: factFromDisplay(er, real ? 'derived' : 'derived', demo),
  };
}

/** عدد المصداقية: جملة شفافية تظهر تحت أي رقم */
export function factLine(f: Fact): string {
  return `${CONFIDENCE_LABELS[f.confidence]} · ${f.sourceLabel}`;
}

// إحصائيات الحساب الكاملة (لشاشة المقارنة) نُقلت إلى services/accountStatsService.ts
