// Powered by OnSpace.AI
import React, { createContext, ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { SavedHook } from '@/types';
import { loadHooks, persistHooks } from '@/services/storageService';

interface HooksContextType {
  hooks: SavedHook[];
  isSavedHook: (id: string) => boolean;
  toggleHook: (hook: SavedHook) => void;
  removeHook: (id: string) => void;
}

export const HooksContext = createContext<HooksContextType | undefined>(undefined);

export function HooksProvider({ children }: { children: ReactNode }) {
  const [hooks, setHooks] = useState<SavedHook[]>([]);

  useEffect(() => {
    loadHooks().then(setHooks);
  }, []);

  const isSavedHook = useCallback((id: string) => hooks.some((h) => h.id === id), [hooks]);

  const toggleHook = useCallback((hook: SavedHook) => {
    setHooks((prev) => {
      const exists = prev.some((h) => h.id === hook.id);
      const next = exists ? prev.filter((h) => h.id !== hook.id) : [hook, ...prev];
      persistHooks(next);
      return next;
    });
  }, []);

  const removeHook = useCallback((id: string) => {
    setHooks((prev) => {
      const next = prev.filter((h) => h.id !== id);
      persistHooks(next);
      return next;
    });
  }, []);

  return <HooksContext.Provider value={{ hooks, isSavedHook, toggleHook, removeHook }}>{children}</HooksContext.Provider>;
}

export function useHooksContext() {
  const ctx = useContext(HooksContext);
  if (!ctx) throw new Error('useHooksContext must be used within HooksProvider');
  return ctx;
}
