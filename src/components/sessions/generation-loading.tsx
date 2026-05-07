'use client';

import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type { Brand } from '@/lib/supabase/types';

const STATUS_INTERVAL_MS = 2200;

function statusSequence(brand: Brand | null, canonicalCount: number): string[] {
  const brandName = brand?.name ?? 'the brand';
  return [
    `Reading ${brandName}'s voice…`,
    `Studying ${canonicalCount > 0 ? canonicalCount : '—'} reference posts…`,
    'Reviewing brand visual identity…',
    'Cross-checking forbidden claims…',
    'Drafting option A…',
    'Drafting option B…',
  ];
}

export function GenerationLoading({
  brand,
  canonicalCount,
}: {
  brand: Brand | null;
  canonicalCount: number;
}) {
  const messages = statusSequence(brand, canonicalCount);

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <p className="font-display text-xs italic uppercase tracking-[0.22em] text-muted-foreground">
          Stage 4 — Generating{brand ? ` · ${brand.name}` : ''}
        </p>
        <h1 className="font-display text-3xl italic tracking-tight">
          Two options on the way.
        </h1>
      </header>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <SkeletonCard messages={messages} offset={0} accent={brand?.accent_color} />
        <SkeletonCard messages={messages} offset={STATUS_INTERVAL_MS / 2} accent={brand?.accent_color} />
      </div>
    </div>
  );
}

function SkeletonCard({
  messages,
  offset,
  accent,
}: {
  messages: string[];
  offset: number;
  accent?: string;
}) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | null = null;
    const start = setTimeout(() => {
      setIndex(1);
      interval = setInterval(() => {
        setIndex((i) => (i + 1) % messages.length);
      }, STATUS_INTERVAL_MS);
    }, offset);
    return () => {
      clearTimeout(start);
      if (interval) clearInterval(interval);
    };
  }, [messages.length, offset]);

  const current = messages[index];

  return (
    <article className="overflow-hidden rounded-xl border border-border bg-surface">
      <div className="relative aspect-square w-full bg-muted">
        <div
          className="absolute inset-0 animate-pulse"
          style={{
            background:
              accent &&
              `radial-gradient(circle at 30% 30%, ${accent}22, transparent 60%)`,
          }}
        />
      </div>
      <div className="flex min-h-[120px] flex-col justify-center gap-3 p-5">
        <AnimatePresence mode="wait">
          <motion.p
            key={current}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.25 }}
            className="font-display text-base italic text-muted-foreground"
          >
            {current}
          </motion.p>
        </AnimatePresence>
      </div>
    </article>
  );
}
