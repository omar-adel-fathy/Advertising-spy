// Powered by OnSpace.AI
import { useContext } from 'react';
import { BrandContext } from '@/contexts/BrandContext';

export function useBrand() {
  const ctx = useContext(BrandContext);
  if (!ctx) throw new Error('useBrand must be used within BrandProvider');
  return ctx;
}
