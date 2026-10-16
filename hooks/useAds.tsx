// Powered by OnSpace.AI
import { useContext } from 'react';
import { AdsContext } from '@/contexts/AdsContext';

export function useAds() {
  const ctx = useContext(AdsContext);
  if (!ctx) throw new Error('useAds must be used within AdsProvider');
  return ctx;
}
