'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import { RefreshCw } from 'lucide-react';
import { useBrand } from '@/components/app-shell/brand-context';
import { Button } from '@/components/ui/button';

type GridState = {
  grid_composite_url: string | null;
  grid_composite_updated_at: string | null;
  canonical_count: number;
};

export function BrandGridPreview() {
  const { currentBrand } = useBrand();
  const [state, setState] = useState<GridState | null>(null);
  const [loading, setLoading] = useState(true);
  const [regenerating, setRegenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    if (!currentBrand) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/library/grid?brandId=${currentBrand.id}`, {
        cache: 'no-store',
      });
      const data: GridState & { error?: string } = await res.json();
      if (!res.ok || data.error) throw new Error(data.error ?? `HTTP ${res.status}`);
      setState({
        grid_composite_url: data.grid_composite_url,
        grid_composite_updated_at: data.grid_composite_updated_at,
        canonical_count: data.canonical_count,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentBrand]);

  async function regenerate() {
    if (!currentBrand) return;
    setRegenerating(true);
    setError(null);
    try {
      const res = await fetch(`/api/library/grid?brandId=${currentBrand.id}`, {
        method: 'POST',
      });
      const data: { grid_composite_url: string | null; error?: string } = await res.json();
      if (!res.ok || data.error) throw new Error(data.error ?? `HTTP ${res.status}`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setRegenerating(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="font-display text-3xl italic tracking-tight">Brand Grid</h1>
        <p className="max-w-prose text-sm text-muted-foreground">
          A 3-wide composite of the canonical reference posts. Auto-regenerates
          whenever a reference is toggled canonical, and ships into every
          generation as a single vision input alongside the individual canonical
          examples.
        </p>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-border bg-surface px-5 py-3 text-sm">
        <div className="flex flex-wrap gap-x-6 gap-y-1">
          <Stat label="Canonical examples" value={state?.canonical_count ?? '—'} />
          <Stat
            label="Last regenerated"
            value={
              state?.grid_composite_updated_at
                ? new Date(state.grid_composite_updated_at).toLocaleString()
                : '—'
            }
          />
        </div>
        <Button
          variant="outline"
          onClick={regenerate}
          disabled={regenerating || loading || !state || state.canonical_count === 0}
        >
          <RefreshCw
            className={regenerating ? 'h-4 w-4 animate-spin' : 'h-4 w-4'}
          />
          {regenerating ? 'Regenerating…' : 'Regenerate now'}
        </Button>
      </div>

      {error && <div className="text-sm text-red-300">{error}</div>}

      {loading ? (
        <div className="rounded-lg border border-border bg-surface px-6 py-12 text-center text-sm text-muted-foreground">
          Loading…
        </div>
      ) : !state || state.canonical_count === 0 ? (
        <div className="rounded-lg border border-dashed border-border bg-surface px-6 py-12 text-center">
          <p className="font-display text-base italic text-muted-foreground">
            No canonical examples marked yet.
          </p>
          <p className="mt-1 text-xs text-muted-foreground/80">
            Toggle 12–15 reference posts canonical to generate a grid.
          </p>
        </div>
      ) : !state.grid_composite_url ? (
        <div className="rounded-lg border border-dashed border-border bg-surface px-6 py-12 text-center">
          <p className="font-display text-base italic text-muted-foreground">
            Composite hasn't been generated yet.
          </p>
          <Button onClick={regenerate} className="mt-4">
            Generate now
          </Button>
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border border-border bg-surface">
          <div className="relative w-full" style={{ aspectRatio: '3 / 4' }}>
            <Image
              key={state.grid_composite_url}
              src={state.grid_composite_url}
              alt="Brand grid composite"
              fill
              sizes="(max-width: 1280px) 100vw, 800px"
              className="object-contain"
              unoptimized
            />
          </div>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="flex items-baseline gap-2">
      <span className="text-xs uppercase tracking-[0.16em] text-muted-foreground">
        {label}
      </span>
      <span className="font-medium tracking-tight">{value}</span>
    </div>
  );
}
