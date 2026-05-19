'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import { Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import type { ReferencePost } from '@/lib/supabase/types';

type Props = {
  brandId: string;
  value: string[]; // selected reference IDs
  disabled?: boolean;
  onChange: (ids: string[]) => void;
};

const MAX_PICKS = 3;

/**
 * Lets the operator pick up to 3 canonical reference posts to flag as
 * "lean into these" — those are surfaced in a dedicated system-prompt
 * section AND appended to the vision input array, so the agent sees and
 * reads them with extra weight.
 *
 * Renders as a row of thumbnails of the current picks + a "Pick references"
 * button that opens a modal grid for selection.
 */
export function LeanIntoPicker({ brandId, value, disabled, onChange }: Props) {
  const [refs, setRefs] = useState<ReferencePost[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let aborted = false;
    setLoading(true);
    fetch(`/api/library/references?brandId=${brandId}`)
      .then((r) => r.json())
      .then((data: { references?: ReferencePost[] }) => {
        if (aborted) return;
        const all = data.references ?? [];
        // Prefer canonical first, then the rest.
        const sorted = [...all].sort((a, b) => {
          if (a.is_canonical_example === b.is_canonical_example) return 0;
          return a.is_canonical_example ? -1 : 1;
        });
        setRefs(sorted);
      })
      .catch(() => {})
      .finally(() => !aborted && setLoading(false));
    return () => {
      aborted = true;
    };
  }, [brandId]);

  const byId = new Map(refs.map((r) => [r.id, r]));
  const picked = value.map((id) => byId.get(id)).filter((r): r is ReferencePost => Boolean(r));

  function toggle(id: string) {
    if (value.includes(id)) {
      onChange(value.filter((x) => x !== id));
    } else if (value.length < MAX_PICKS) {
      onChange([...value, id]);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        {picked.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            None picked — the agent will rely on the full canonical set.
          </p>
        ) : (
          picked.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => !disabled && toggle(r.id)}
              disabled={disabled}
              className="group relative h-16 w-16 overflow-hidden rounded-md border border-border"
              aria-label="Remove this pick"
            >
              <Image
                src={r.reference_image_url}
                alt=""
                fill
                sizes="64px"
                className="object-cover transition group-hover:opacity-60"
                unoptimized
              />
            </button>
          ))
        )}
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setOpen(true)}
          disabled={disabled || loading}
        >
          {picked.length === 0
            ? 'Pick references'
            : picked.length === MAX_PICKS
              ? 'Change picks'
              : `Pick more (${picked.length}/${MAX_PICKS})`}
        </Button>
        {picked.length > 0 && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onChange([])}
            disabled={disabled}
          >
            Clear
          </Button>
        )}
      </div>

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Lean into these references"
        description={`Pick up to ${MAX_PICKS}. The agent reads them with extra weight and the picked images get prepended to its visual input.`}
      >
        <div className="flex flex-col gap-4">
          {loading ? (
            <p className="text-sm text-muted-foreground">Loading references…</p>
          ) : refs.length === 0 ? (
            <p className="text-sm text-muted-foreground">No references seeded yet.</p>
          ) : (
            <div className="grid max-h-[60vh] grid-cols-3 gap-3 overflow-y-auto pr-1 sm:grid-cols-4">
              {refs.map((r) => {
                const selected = value.includes(r.id);
                const idx = value.indexOf(r.id);
                const reachedMax = value.length >= MAX_PICKS && !selected;
                return (
                  <button
                    key={r.id}
                    type="button"
                    disabled={reachedMax}
                    onClick={() => toggle(r.id)}
                    className={cn(
                      'group relative aspect-square overflow-hidden rounded-md border transition',
                      selected
                        ? 'border-foreground'
                        : reachedMax
                          ? 'cursor-not-allowed border-border opacity-40'
                          : 'border-border hover:border-foreground/40',
                    )}
                    title={r.on_image_headline ?? r.caption.slice(0, 60)}
                  >
                    <Image
                      src={r.reference_image_url}
                      alt=""
                      fill
                      sizes="(max-width: 640px) 33vw, 25vw"
                      className="object-cover"
                      unoptimized
                    />
                    {selected && (
                      <span className="absolute right-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-full bg-foreground text-background text-[10px] font-semibold">
                        {idx + 1}
                      </span>
                    )}
                    {r.is_canonical_example && !selected && (
                      <span className="absolute left-1.5 top-1.5 rounded-full bg-background/80 px-2 py-0.5 text-[9px] uppercase tracking-[0.16em] text-foreground/80">
                        Canonical
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
          <div className="flex items-center justify-between border-t border-border pt-3">
            <p className="text-xs text-muted-foreground">
              {value.length} / {MAX_PICKS} selected
            </p>
            <Button onClick={() => setOpen(false)} size="sm">
              <Check className="h-4 w-4" /> Done
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
