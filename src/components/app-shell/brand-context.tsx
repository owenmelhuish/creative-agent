'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import type { Brand } from '@/lib/supabase/types';

type BrandContextValue = {
  brands: Brand[];
  currentBrand: Brand | null;
  setCurrentBrandSlug: (slug: string) => void;
};

const BrandContext = createContext<BrandContextValue | null>(null);

const STORAGE_KEY = 'pa.current-brand-slug';

export function BrandProvider({
  brands,
  children,
}: {
  brands: Brand[];
  children: ReactNode;
}) {
  const [slug, setSlug] = useState<string | null>(null);

  useEffect(() => {
    if (brands.length === 0) {
      setSlug(null);
      return;
    }
    const stored =
      typeof window === 'undefined' ? null : window.localStorage.getItem(STORAGE_KEY);
    if (stored && brands.some((b) => b.slug === stored)) {
      setSlug(stored);
    } else {
      setSlug(brands[0].slug);
    }
  }, [brands]);

  const setCurrentBrandSlug = useCallback((next: string) => {
    setSlug(next);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(STORAGE_KEY, next);
    }
  }, []);

  const currentBrand = useMemo(
    () => brands.find((b) => b.slug === slug) ?? null,
    [brands, slug],
  );

  const themeStyle = currentBrand
    ? ({ ['--brand-accent']: currentBrand.accent_color } as CSSProperties)
    : undefined;

  return (
    <BrandContext.Provider value={{ brands, currentBrand, setCurrentBrandSlug }}>
      <div style={themeStyle} className="contents">
        {children}
      </div>
    </BrandContext.Provider>
  );
}

export function useBrand(): BrandContextValue {
  const ctx = useContext(BrandContext);
  if (!ctx) throw new Error('useBrand must be used inside <BrandProvider>');
  return ctx;
}
