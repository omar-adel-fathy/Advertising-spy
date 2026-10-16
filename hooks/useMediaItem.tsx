// Powered by OnSpace.AI
import { useMemo } from 'react';
import { MediaItem } from '@/types';
import { useSpy } from './useSpy';
import { useAds } from './useAds';
import { useSaved } from './useSaved';

// Finds a MediaItem by id across current spy results, ads results and saved items.
export function useMediaItem(id?: string): MediaItem | undefined {
  const spy = useSpy();
  const ads = useAds();
  const { saved } = useSaved();

  return useMemo(() => {
    if (!id) return undefined;
    return (
      spy.results.find((i) => i.id === id) ||
      ads.allResults.find((i) => i.id === id) ||
      saved.find((i) => i.id === id)
    );
  }, [id, spy.results, ads.allResults, saved]);
}
