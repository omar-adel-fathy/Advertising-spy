// Powered by OnSpace.AI
import { useContext } from 'react';
import { SavedContext } from '@/contexts/SavedContext';

export function useSaved() {
  const ctx = useContext(SavedContext);
  if (!ctx) throw new Error('useSaved must be used within SavedProvider');
  return ctx;
}
