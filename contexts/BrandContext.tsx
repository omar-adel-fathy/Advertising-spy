// Powered by OnSpace.AI
import React, { createContext, ReactNode, useCallback, useEffect, useState } from 'react';
import { Brand } from '@/types';
import { loadBrand, persistBrand } from '@/services/storageService';

const EMPTY_BRAND: Brand = {
  name: '',
  description: '',
  niche: '',
  tone: 'ودود ومباشر',
  primaryColor: '#101C36',
  accentColor: '#19C3B1',
};

interface BrandContextType {
  brand: Brand;
  isConfigured: boolean;
  saveBrand: (b: Brand) => void;
}

export const BrandContext = createContext<BrandContextType | undefined>(undefined);

export function BrandProvider({ children }: { children: ReactNode }) {
  const [brand, setBrand] = useState<Brand>(EMPTY_BRAND);

  useEffect(() => {
    loadBrand().then((b) => {
      if (b) setBrand(b);
    });
  }, []);

  const saveBrand = useCallback((b: Brand) => {
    setBrand(b);
    persistBrand(b);
  }, []);

  return (
    <BrandContext.Provider value={{ brand, isConfigured: !!brand.name.trim(), saveBrand }}>
      {children}
    </BrandContext.Provider>
  );
}
