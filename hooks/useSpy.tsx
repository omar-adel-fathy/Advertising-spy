// Powered by OnSpace.AI
import { useContext } from 'react';
import { SpyContext } from '@/contexts/SpyContext';

export function useSpy() {
  const ctx = useContext(SpyContext);
  if (!ctx) throw new Error('useSpy must be used within SpyProvider');
  return ctx;
}
