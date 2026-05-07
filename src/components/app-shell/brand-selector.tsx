'use client';

import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useBrand } from './brand-context';

export function BrandSelector() {
  const { brands, currentBrand, setCurrentBrandSlug } = useBrand();

  if (brands.length === 0) {
    return (
      <span className="font-display text-xs italic text-muted-foreground">
        no brands seeded yet
      </span>
    );
  }

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          aria-label="Switch brand"
          className="group inline-flex items-center gap-2 rounded-md px-2 py-1 text-sm transition hover:bg-muted focus:outline-none focus-visible:ring-1 focus-visible:ring-ring"
        >
          <span
            className="h-2 w-2 rounded-full"
            style={{ backgroundColor: currentBrand?.accent_color ?? 'transparent' }}
          />
          <span className="font-medium tracking-tight">
            {currentBrand?.name ?? 'Select brand'}
          </span>
          <ChevronDown className="h-3.5 w-3.5 text-muted-foreground transition group-data-[state=open]:rotate-180" />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="start"
          sideOffset={8}
          className="z-50 min-w-[220px] overflow-hidden rounded-md border border-border bg-surface p-1 shadow-xl"
        >
          {brands.map((b) => (
            <DropdownMenu.Item
              key={b.slug}
              onSelect={() => setCurrentBrandSlug(b.slug)}
              className={cn(
                'flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm outline-none',
                'data-[highlighted]:bg-muted',
              )}
            >
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: b.accent_color }}
              />
              <span className="flex-1 truncate">{b.name}</span>
              {currentBrand?.slug === b.slug && (
                <Check className="h-3.5 w-3.5 text-muted-foreground" />
              )}
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
