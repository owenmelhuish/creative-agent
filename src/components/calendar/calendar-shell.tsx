'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useBrand } from '@/components/app-shell/brand-context';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { ApprovedPost, Brand } from '@/lib/supabase/types';
import { MonthGrid } from './month-grid';
import { PostDrawer } from './post-drawer';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

type FilterMode = 'current' | 'all';

function monthLabel(year: number, month0: number): string {
  return new Date(year, month0, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });
}

function monthQuery(year: number, month0: number): string {
  return `${year}-${String(month0 + 1).padStart(2, '0')}`;
}

export function CalendarShell() {
  const { brands, currentBrand } = useBrand();
  const today = new Date();
  const [year, setYear] = useState(today.getFullYear());
  const [month0, setMonth0] = useState(today.getMonth());
  const [filter, setFilter] = useState<FilterMode>('current');
  const [posts, setPosts] = useState<ApprovedPost[]>([]);
  const [postBrands, setPostBrands] = useState<Brand[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openPostId, setOpenPostId] = useState<string | null>(null);

  const month = useMemo(() => monthQuery(year, month0), [year, month0]);

  const load = useCallback(async () => {
    if (!currentBrand && filter === 'current') return;
    setLoading(true);
    setError(null);
    try {
      const brandIdParam = filter === 'all' ? 'all' : currentBrand?.id;
      if (!brandIdParam) return;
      const res = await fetch(
        `/api/calendar/posts?month=${month}&brandId=${brandIdParam}`,
        { cache: 'no-store' },
      );
      const data: { posts: ApprovedPost[]; brands: Brand[]; error?: string } =
        await res.json();
      if (!res.ok || data.error) throw new Error(data.error ?? `HTTP ${res.status}`);
      setPosts(data.posts ?? []);
      setPostBrands(data.brands ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [month, filter, currentBrand]);

  useEffect(() => {
    void load();
  }, [load]);

  function shiftMonth(delta: number) {
    let m = month0 + delta;
    let y = year;
    if (m < 0) {
      m = 11;
      y -= 1;
    } else if (m > 11) {
      m = 0;
      y += 1;
    }
    setMonth0(m);
    setYear(y);
  }

  function goToday() {
    setYear(today.getFullYear());
    setMonth0(today.getMonth());
  }

  const brandLookup = useMemo(() => {
    const map = new Map<string, Brand>();
    for (const b of postBrands) map.set(b.id, b);
    if (currentBrand && !map.has(currentBrand.id)) {
      map.set(currentBrand.id, currentBrand);
    }
    for (const b of brands) if (!map.has(b.id)) map.set(b.id, b);
    return map;
  }, [postBrands, brands, currentBrand]);

  const openPost = openPostId
    ? posts.find((p) => p.id === openPostId) ?? null
    : null;
  const openPostBrand = openPost ? brandLookup.get(openPost.brand_id) ?? null : null;

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <p className="font-display text-xs italic uppercase tracking-[0.22em] text-muted-foreground">
            Stage 7 — Calendar
          </p>
          <h1 className="font-display text-4xl italic tracking-tight">
            {monthLabel(year, month0)}
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <FilterToggle
            filter={filter}
            setFilter={setFilter}
            currentBrandName={currentBrand?.name ?? null}
          />
          <div className="ml-2 flex items-center gap-1 rounded-md border border-border bg-surface p-1">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => shiftMonth(-1)}
              aria-label="Previous month"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button variant="ghost" size="sm" onClick={goToday}>
              Today
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => shiftMonth(1)}
              aria-label="Next month"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </header>

      <div className="grid grid-cols-7 gap-px text-[10px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
        {WEEKDAYS.map((d) => (
          <div key={d} className="px-2 py-2">
            {d}
          </div>
        ))}
      </div>

      {error && <div className="text-sm text-red-300">{error}</div>}

      <MonthGrid
        year={year}
        month0={month0}
        posts={posts}
        brandLookup={brandLookup}
        loading={loading}
        onTileClick={(id) => setOpenPostId(id)}
      />

      {posts.length === 0 && !loading && <EmptyMonth />}

      <PostDrawer
        post={openPost}
        brand={openPostBrand}
        onClose={() => setOpenPostId(null)}
        onChanged={load}
      />
    </div>
  );
}

function FilterToggle({
  filter,
  setFilter,
  currentBrandName,
}: {
  filter: FilterMode;
  setFilter: (f: FilterMode) => void;
  currentBrandName: string | null;
}) {
  return (
    <div className="flex items-center rounded-md border border-border bg-surface p-1 text-xs">
      <button
        type="button"
        onClick={() => setFilter('current')}
        className={cn(
          'rounded px-3 py-1 transition',
          filter === 'current'
            ? 'bg-muted text-foreground'
            : 'text-muted-foreground hover:text-foreground',
        )}
      >
        {currentBrandName ?? 'Current brand'}
      </button>
      <button
        type="button"
        onClick={() => setFilter('all')}
        className={cn(
          'rounded px-3 py-1 transition',
          filter === 'all'
            ? 'bg-muted text-foreground'
            : 'text-muted-foreground hover:text-foreground',
        )}
      >
        All brands
      </button>
    </div>
  );
}

function EmptyMonth() {
  return (
    <div className="rounded-lg border border-dashed border-border bg-surface px-6 py-12 text-center">
      <p className="font-display text-base italic text-muted-foreground">
        Nothing scheduled this month — yet.
      </p>
      <p className="mt-1 text-xs text-muted-foreground/80">
        Accepted cards from new sessions land here automatically.
      </p>
    </div>
  );
}
