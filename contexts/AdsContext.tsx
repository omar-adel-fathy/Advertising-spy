// Powered by OnSpace.AI
import React, { createContext, ReactNode, useCallback, useMemo, useState } from 'react';
import { MediaItem, MediaType } from '@/types';
import { isFacebookAd, isInstagramAd, searchAds } from '@/services/mediaService';

export interface AdsFilters {
  type: 'all' | MediaType;
  status: 'all' | 'active' | 'inactive';
  placement: 'all' | 'instagram' | 'facebook';
}

interface AdsContextType {
  keyword: string;
  loading: boolean;
  hasSearched: boolean;
  allResults: MediaItem[];
  results: MediaItem[];
  filters: AdsFilters;
  setKeyword: (k: string) => void;
  setFilters: (f: AdsFilters) => void;
  search: () => void;
}

export const AdsContext = createContext<AdsContextType | undefined>(undefined);

export function AdsProvider({ children }: { children: ReactNode }) {
  const [keyword, setKeyword] = useState('');
  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [allResults, setAllResults] = useState<MediaItem[]>([]);
  const [filters, setFilters] = useState<AdsFilters>({ type: 'all', status: 'all', placement: 'all' });

  const search = useCallback(() => {
    if (!keyword.trim()) return;
    setLoading(true);
    setHasSearched(true);
    setTimeout(() => {
      setAllResults(searchAds(keyword));
      setLoading(false);
    }, 900);
  }, [keyword]);

  const results = useMemo(() => {
    return allResults.filter((a) => {
      if (filters.type !== 'all' && a.type !== filters.type) return false;
      if (filters.status === 'active' && !a.adActive) return false;
      if (filters.status === 'inactive' && a.adActive) return false;
      if (filters.placement === 'instagram' && !isInstagramAd(a)) return false;
      if (filters.placement === 'facebook' && !isFacebookAd(a)) return false;
      return true;
    });
  }, [allResults, filters]);

  return (
    <AdsContext.Provider
      value={{ keyword, loading, hasSearched, allResults, results, filters, setKeyword, setFilters, search }}
    >
      {children}
    </AdsContext.Provider>
  );
}
