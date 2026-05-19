'use client';

import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, Check, RefreshCw, X } from 'lucide-react';
import Image from 'next/image';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { Brand, GeneratedCard } from '@/lib/supabase/types';
import { RejectionChips } from './rejection-chips';

type Props = {
  card: GeneratedCard;
  brand: Brand;
  uploadedCreativeUrl: string | null;
  delayIndex: number;
  state: 'pending' | 'scheduled' | 'rejected';
  scheduledFor?: string | null;
  rejectionReason: string | null;
  disabled: boolean;
  regenerating?: boolean;
  onAccept: () => void;
  onReject: (reason: string) => void;
  onRegenerate: (feedback: string) => void;
};

export function IgMockupCard({
  card,
  brand,
  uploadedCreativeUrl,
  delayIndex,
  state,
  scheduledFor,
  rejectionReason,
  disabled,
  regenerating,
  onAccept,
  onReject,
  onRegenerate,
}: Props) {
  const [chipsOpen, setChipsOpen] = useState(false);
  const blocked = (card.compliance_violations?.length ?? 0) > 0;

  function handleRegenerate(feedback: string) {
    setChipsOpen(false);
    onRegenerate(feedback);
  }

  return (
    <motion.article
      initial={{ opacity: 0, y: 12, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.45, delay: delayIndex * 0.1, ease: [0.2, 0.8, 0.2, 1] }}
      className={cn(
        'relative flex flex-col overflow-hidden rounded-xl border border-border bg-surface',
        state === 'rejected' && 'opacity-60',
        state === 'scheduled' && 'ring-1 ring-emerald-400/50',
      )}
    >
      {regenerating && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-background/80 backdrop-blur-sm">
          <div className="flex flex-col items-center gap-3 text-center">
            <RefreshCw className="h-5 w-5 animate-spin text-foreground/70" />
            <p className="font-display text-sm italic text-muted-foreground">
              Rethinking this one…
            </p>
            <p className="max-w-xs text-[11px] text-muted-foreground/70">
              Re-reading the brand grid, your feedback, and the rejected angle.
            </p>
          </div>
        </div>
      )}
      <div className="relative aspect-square w-full overflow-hidden bg-muted">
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
          <IdeationImageMockup card={card} brand={brand} />
        )}
      </div>

      <div className="flex items-center gap-2.5 border-b border-border px-4 py-3 text-xs">
        <span
          className="grid h-7 w-7 place-items-center rounded-full text-[10px] font-semibold uppercase tracking-tight text-background"
          style={{
            background: `radial-gradient(circle at 30% 30%, ${brand.accent_color}, ${brand.accent_color}cc 60%, ${brand.accent_color}66)`,
          }}
        >
          {brand.name.slice(0, 1)}
        </span>
        <div className="flex min-w-0 flex-col leading-tight">
          <span className="truncate font-medium tracking-tight">{brand.name}</span>
          {brand.ig_handle && (
            <span className="truncate text-[11px] text-muted-foreground">{brand.ig_handle}</span>
          )}
        </div>
        <span
          className={cn(
            'ml-auto text-[10px] uppercase tracking-[0.16em]',
            state === 'scheduled'
              ? 'text-emerald-300'
              : state === 'rejected'
                ? 'text-muted-foreground/70'
                : 'text-muted-foreground/70',
          )}
        >
          {state === 'scheduled'
            ? scheduledFor
              ? `Scheduled · ${scheduledFor}`
              : 'Scheduled'
            : state === 'rejected'
              ? 'Rejected'
              : 'Draft'}
        </span>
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

        {state === 'rejected' && rejectionReason && (
          <p className="text-[11px] text-muted-foreground">
            Rejected — <span className="text-foreground/80">{rejectionReason}</span>
          </p>
        )}
      </div>

      <AnimatePresence>
        {chipsOpen && state === 'pending' && (
          <RejectionChips
            onReject={(reason) => {
              setChipsOpen(false);
              onReject(reason);
            }}
            onRegenerate={handleRegenerate}
            onCancel={() => setChipsOpen(false)}
            busy={disabled}
          />
        )}
      </AnimatePresence>

      {state === 'pending' && !chipsOpen && (
        <div className="flex items-center justify-end gap-2 border-t border-border px-4 py-3">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setChipsOpen(true)}
            disabled={disabled}
            aria-label="Reject"
          >
            <X className="h-4 w-4" /> Reject
          </Button>
          <Button size="sm" onClick={onAccept} disabled={disabled || blocked}>
            <Check className="h-4 w-4" /> Accept
          </Button>
        </div>
      )}
    </motion.article>
  );
}

/**
 * Ideation pipeline image-area treatment per SPEC-2.md §4 Stage 5:
 * "designed, not a real screenshot — stylized but recognizable as IG-flavored".
 * Headline + CTA laid in over a brand-tinted gradient as a credible mockup
 * the operator can decide on.
 */
function IdeationImageMockup({ card, brand }: { card: GeneratedCard; brand: Brand }) {
  const accent = brand.accent_color;
  return (
    <div
      className="relative flex h-full w-full items-center justify-center overflow-hidden"
      style={{
        background: `radial-gradient(120% 80% at 30% 20%, ${accent}55, transparent 65%), radial-gradient(120% 100% at 80% 90%, ${accent}33, transparent 70%), #0a0a0a`,
      }}
    >
      <div
        aria-hidden
        className="absolute inset-0 opacity-[0.04]"
        style={{
          backgroundImage:
            'repeating-linear-gradient(0deg, rgba(255,255,255,0.7) 0 1px, transparent 1px 6px)',
        }}
      />
      <div className="relative z-10 flex max-w-[80%] flex-col items-center gap-4 text-center">
        {card.on_image ? (
          <>
            <p className="font-display text-2xl italic leading-tight text-foreground sm:text-3xl">
              {card.on_image.headline}
            </p>
            <span className="h-px w-10 bg-foreground/30" />
            <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-foreground/80">
              {card.on_image.cta}
            </p>
          </>
        ) : (
          <p className="font-display text-base italic text-muted-foreground">
            (visual to be designed)
          </p>
        )}
      </div>
    </div>
  );
}
