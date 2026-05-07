'use client';

import { motion } from 'framer-motion';
import { AlertCircle, Check, X } from 'lucide-react';
import Image from 'next/image';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { Brand, GeneratedCard } from '@/lib/supabase/types';

type Props = {
  card: GeneratedCard;
  brand: Brand;
  uploadedCreativeUrl: string | null;
  delayIndex: number;
  state: 'pending' | 'accepted' | 'rejected';
  disabled: boolean;
  onAccept: () => void;
  onReject: () => void;
};

export function IgMockupCard({
  card,
  brand,
  uploadedCreativeUrl,
  delayIndex,
  state,
  disabled,
  onAccept,
  onReject,
}: Props) {
  const blocked = (card.compliance_violations?.length ?? 0) > 0;

  return (
    <motion.article
      initial={{ opacity: 0, y: 12, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.45, delay: delayIndex * 0.1, ease: [0.2, 0.8, 0.2, 1] }}
      className={cn(
        'flex flex-col overflow-hidden rounded-xl border border-border bg-surface',
        state === 'rejected' && 'opacity-50',
        state === 'accepted' && 'ring-1 ring-foreground/40',
      )}
    >
      <div className="relative aspect-square w-full bg-muted">
        {uploadedCreativeUrl ? (
          <Image
            src={uploadedCreativeUrl}
            alt=""
            fill
            sizes="(max-width: 768px) 100vw, 50vw"
            className="object-cover"
            unoptimized
          />
        ) : (
          // Ideation pipeline placeholder (Week 4 will design this surface)
          <div className="flex h-full items-center justify-center px-6 text-center">
            <div className="flex flex-col items-center gap-2">
              {card.on_image && (
                <>
                  <p className="font-display text-2xl italic leading-snug text-foreground">
                    {card.on_image.headline}
                  </p>
                  <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">
                    {card.on_image.cta}
                  </p>
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {/* IG-style brand strip */}
      <div className="flex items-center gap-2 border-b border-border px-4 py-3 text-xs">
        <span
          className="h-5 w-5 rounded-full"
          style={{ backgroundColor: brand.accent_color }}
        />
        <span className="font-medium tracking-tight">{brand.name}</span>
        {brand.ig_handle && (
          <span className="text-muted-foreground">{brand.ig_handle}</span>
        )}
      </div>

      <div className="flex flex-col gap-3 p-4">
        <p className="whitespace-pre-line text-sm leading-relaxed">{card.caption}</p>
        <div className="flex flex-wrap gap-x-2 gap-y-1 text-[13px] text-sky-400/80">
          {card.hashtags.map((h) => (
            <span key={h}>#{h}</span>
          ))}
        </div>
        {card.creative_direction && (
          <details className="rounded-md border border-border bg-background/40 p-3 text-xs">
            <summary className="cursor-pointer font-medium tracking-tight text-muted-foreground">
              Creative brief for the designer
            </summary>
            <p className="mt-2 whitespace-pre-line leading-relaxed text-muted-foreground">
              {card.creative_direction}
            </p>
          </details>
        )}
        <p
          className="text-[11px] italic text-muted-foreground/70"
          title="Why the agent picked this direction"
        >
          {card.rationale}
        </p>

        {blocked && (
          <div className="flex items-start gap-2 rounded-md border border-amber-900/40 bg-amber-950/30 p-3 text-xs text-amber-200">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <div>
              <strong className="font-medium">Compliance violation</strong>
              <p className="mt-1 text-amber-200/80">
                Mentions a forbidden phrase even after retry — accept disabled. (
                {card.compliance_violations?.join(', ')})
              </p>
            </div>
          </div>
        )}
      </div>

      <div className="flex items-center justify-end gap-2 border-t border-border px-4 py-3">
        <Button
          variant="ghost"
          size="sm"
          onClick={onReject}
          disabled={disabled || state !== 'pending'}
          aria-label="Reject"
        >
          <X className="h-4 w-4" /> Reject
        </Button>
        <Button
          size="sm"
          onClick={onAccept}
          disabled={disabled || state !== 'pending' || blocked}
        >
          <Check className="h-4 w-4" /> Accept
        </Button>
      </div>
    </motion.article>
  );
}
