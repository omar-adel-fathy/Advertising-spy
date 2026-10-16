// Powered by OnSpace.AI
// إحصائيات حساب كامل (لشاشة المقارنة) — ملف مستقل لتجنب دورة الاستيراد مع analysisService
import { AccountStats, MediaItem, PlatformKey } from '@/types';
import { analyzeMedia } from './analysisService';

function isFiniteNumber(n: unknown): n is number {
  return typeof n === 'number' && Number.isFinite(n);
}

export function accountStats(
  items: MediaItem[],
  handle: string,
  platform: PlatformKey,
): AccountStats {
  const scores = items.map((i) => analyzeMedia(i).score);
  const rates = items
    .map((i) => {
      const m = i.metrics;
      if (!isFiniteNumber(m.views) || m.views <= 0) return null;
      return Math.round((((m.likes + m.comments + m.shares + m.saves) / m.views) * 100) * 10) / 10;
    })
    .filter((r): r is number => isFiniteNumber(r));
  const hookScores = items
    .map((i) => ({ text: i.hook, score: analyzeMedia(i).score }))
    .sort((a, b) => b.score - a.score);

  const avgScore = scores.length
    ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
    : 0;
  const avgRate = rates.length
    ? Math.round((rates.reduce((a, b) => a + b, 0) / rates.length) * 10) / 10
    : 0;

  return {
    handle,
    platform,
    postCount: items.length,
    avgScore,
    avgEngagementRate: avgRate,
    topHooks: hookScores.slice(0, 3),
    totalViews: items.reduce((a, i) => a + (isFiniteNumber(i.metrics.views) ? i.metrics.views : 0), 0),
  };
}
