// Powered by OnSpace.AI
import React, { createContext, ReactNode, useCallback, useMemo, useState } from 'react';
import { Alert } from 'react-native';
import { MediaItem, PlatformKey, SortKey } from '@/types';
import { analyzeCompetitor, analyzeCompetitorReal } from '@/services/mediaService';
import { aiStatus } from '@/services/aiService';

interface SpyContextType {
  platform: PlatformKey | null;
  url: string;
  loading: boolean;
  hasAnalyzed: boolean;
  results: MediaItem[];
  sortKey: SortKey;
  setPlatform: (p: PlatformKey) => void;
  setUrl: (u: string) => void;
  setSortKey: (s: SortKey) => void;
  analyze: () => void;
  /** نتائج آخر تحليل مع بياناتها (للمقارنة بين الحسابات) */
  lastAnalysis: { platform: PlatformKey; handle: string; items: MediaItem[] } | null;
}

export const SpyContext = createContext<SpyContextType | undefined>(undefined);

function engagement(m: MediaItem['metrics']) {
  return m.likes + m.comments + m.shares + m.saves;
}

export function SpyProvider({ children }: { children: ReactNode }) {
  const [platform, setPlatform] = useState<PlatformKey | null>(null);
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [hasAnalyzed, setHasAnalyzed] = useState(false);
  const [rawResults, setRawResults] = useState<MediaItem[]>([]);
  const [lastAnalysis, setLastAnalysis] = useState<{
    platform: PlatformKey;
    handle: string;
    items: MediaItem[];
  } | null>(null);
  const [sortKey, setSortKey] = useState<SortKey>('top');

  const analyze = useCallback(() => {
    if (!platform) return;
    setLoading(true);
    setHasAnalyzed(true);

    (async () => {
      // YouTube + مفتاح متوفر → بيانات حقيقية من YouTube Data API v3
      if (platform === 'youtube' && aiStatus().youtubeConfigured) {
        const res = await analyzeCompetitorReal(platform, url);
        if (res && res.real) {
          if (!res.items.length) {
            Alert.alert('لا توجد فيديوهات', res.error || 'القناة موجودة لكن بلا فيديوهات عامة');
            setRawResults([]);
            setLastAnalysis(null);
            setLoading(false);
            return;
          }
          const handle = res.items[0]?.author || '@youtube';
          setRawResults(res.items);
          setLastAnalysis({ platform, handle, items: res.items });
          setLoading(false);
          return;
        }
        // المفتاح موجود لكن الجلب فشل — نبلغ ونكمل بالمحاكاة
        Alert.alert('تعذّر جلب بيانات YouTube الحقيقية', 'تم استخدام بيانات تجريبية بدلًا منها. تأكد من صحة المفتاح وحدود الاستخدام.');
      }

      // المحاكاة كما كانت (TikTok/Instagram أو YouTube بدون مفتاح أو عند فشل الجلب)
      setTimeout(() => {
        const handle = (url || '').trim().toLowerCase().replace(/https?:\/\//, '').split('/').filter(Boolean).pop() || 'competitor';
        const items = analyzeCompetitor(platform, url);
        setRawResults(items);
        setLastAnalysis({ platform, handle: `@${handle.replace(/[^a-z0-9_.]/gi, '') || 'competitor'}`, items });
        setLoading(false);
      }, 900);
    })();
  }, [platform, url]);

  const results = useMemo(() => {
    const arr = [...rawResults];
    if (sortKey === 'views_desc') arr.sort((a, b) => b.metrics.views - a.metrics.views);
    else if (sortKey === 'views_asc') arr.sort((a, b) => a.metrics.views - b.metrics.views);
    else arr.sort((a, b) => engagement(b.metrics) - engagement(a.metrics));
    return arr;
  }, [rawResults, sortKey]);

  return (
    <SpyContext.Provider
      value={{
        platform,
        url,
        loading,
        hasAnalyzed,
        results,
        sortKey,
        setPlatform,
        setUrl,
        setSortKey,
        analyze,
        lastAnalysis,
      }}
    >
      {children}
    </SpyContext.Provider>
  );
}
