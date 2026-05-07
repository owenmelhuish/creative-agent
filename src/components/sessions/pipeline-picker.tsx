'use client';

import Link from 'next/link';
import { ArrowRight, Pen, Sparkles } from 'lucide-react';
import { useBrand } from '@/components/app-shell/brand-context';
import { cn } from '@/lib/utils';

const pipelines = [
  {
    href: '/sessions/new/copywriting',
    label: 'Copywriting Only',
    tagline: 'I have an existing creative. Write the caption.',
    icon: Pen,
    enabled: true,
    note: null as string | null,
  },
  {
    href: '/sessions/new/ideation',
    label: 'Creative Ideation',
    tagline: 'I have a brief or theme. Help me develop the post.',
    icon: Sparkles,
    enabled: true,
    note: null as string | null,
  },
];

export function PipelinePicker() {
  const { currentBrand } = useBrand();

  return (
    <div className="flex flex-col gap-10">
      <header className="flex flex-col gap-2">
        <p className="font-display text-xs italic uppercase tracking-[0.22em] text-muted-foreground">
          Stage 1 — New Session{currentBrand ? ` · ${currentBrand.name}` : ''}
        </p>
        <h1 className="font-display text-4xl italic tracking-tight">
          Where are you starting from?
        </h1>
      </header>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {pipelines.map((p) => {
          const Icon = p.icon;
          const card = (
            <article
              className={cn(
                'group relative flex h-full flex-col gap-6 rounded-xl border border-border bg-surface p-8 transition',
                p.enabled
                  ? 'hover:border-foreground/40 hover:bg-surface/80'
                  : 'cursor-not-allowed opacity-50',
              )}
            >
              <Icon className="h-6 w-6 text-muted-foreground" />
              <div className="flex flex-col gap-2">
                <h2 className="font-display text-2xl italic tracking-tight">
                  {p.label}
                </h2>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {p.tagline}
                </p>
              </div>
              <div className="mt-auto flex items-center justify-between text-xs text-muted-foreground">
                <span>{p.note ?? 'Continue'}</span>
                {p.enabled && (
                  <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1 group-hover:text-foreground" />
                )}
              </div>
            </article>
          );
          return p.enabled ? (
            <Link key={p.href} href={p.href} className="block">
              {card}
            </Link>
          ) : (
            <div key={p.href}>{card}</div>
          );
        })}
      </div>
    </div>
  );
}
