'use client';

import { useBrand } from '@/components/app-shell/brand-context';
import { LibrarySidebar } from './library-sidebar';
import { type ReactNode } from 'react';

export function LibraryShell({ children }: { children: ReactNode }) {
  const { brands, currentBrand } = useBrand();

  if (brands.length === 0) {
    return (
      <div className="flex flex-col items-start gap-3">
        <p className="font-display text-xs italic uppercase tracking-[0.2em] text-muted-foreground">
          Library
        </p>
        <h1 className="font-display text-3xl italic tracking-tight">
          No brands seeded yet.
        </h1>
        <p className="max-w-md text-muted-foreground">
          Run <code className="font-mono text-xs">npm run seed</code> to insert the
          starter brand records, then refresh.
        </p>
      </div>
    );
  }

  if (!currentBrand) {
    return (
      <div className="text-muted-foreground">Loading brand context…</div>
    );
  }

  return (
    <div className="flex gap-12">
      <LibrarySidebar />
      <div className="min-w-0 flex-1">
        <header className="mb-10 flex items-baseline gap-3">
          <span
            className="h-2 w-2 rounded-full"
            style={{ backgroundColor: currentBrand.accent_color }}
          />
          <p className="font-display text-xs italic uppercase tracking-[0.22em] text-muted-foreground">
            {currentBrand.name} · Library
          </p>
        </header>
        {children}
      </div>
    </div>
  );
}
