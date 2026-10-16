// Powered by OnSpace.AI
import React, { createContext, ReactNode, useCallback, useEffect, useState } from 'react';
import { MediaItem } from '@/types';
import { loadSaved, persistSaved } from '@/services/storageService';

interface SavedContextType {
  saved: MediaItem[];
  isSaved: (id: string) => boolean;
  toggleSave: (item: MediaItem) => void;
  removeSaved: (id: string) => void;
}

export const SavedContext = createContext<SavedContextType | undefined>(undefined);

export function SavedProvider({ children }: { children: ReactNode }) {
  const [saved, setSaved] = useState<MediaItem[]>([]);

  useEffect(() => {
    loadSaved().then(setSaved);
  }, []);

  const isSaved = useCallback((id: string) => saved.some((s) => s.id === id), [saved]);

  const toggleSave = useCallback((item: MediaItem) => {
    setSaved((prev) => {
      const exists = prev.some((s) => s.id === item.id);
      const next = exists ? prev.filter((s) => s.id !== item.id) : [item, ...prev];
      persistSaved(next);
      return next;
    });
  }, []);

  const removeSaved = useCallback((id: string) => {
    setSaved((prev) => {
      const next = prev.filter((s) => s.id !== id);
      persistSaved(next);
      return next;
    });
  }, []);

  return (
    <SavedContext.Provider value={{ saved, isSaved, toggleSave, removeSaved }}>
      {children}
    </SavedContext.Provider>
  );
}
