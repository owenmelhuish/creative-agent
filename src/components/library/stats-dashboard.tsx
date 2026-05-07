'use client';

import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { useBrand } from '@/components/app-shell/brand-context';
import { cn } from '@/lib/utils';
import type { Pipeline } from '@/lib/supabase/types';

type StatsResponse = {
  overallRate: number | null;
  acceptedCount: number;
  rejectedCount: number;
  approvedPosts: number;
  perPipeline: Record<Pipeline, { accepted: number; rejected: number; rate: number | null }>;
  topReasons: Array<{ reason: string; count: number }>;
  trend: Array<{ weekStart: string; accepted: number; rejected: number; rate: number | null }>;
  windowWeeks: number;
  error?: string;
};

export function StatsDashboard() {
  const { currentBrand } = useBrand();
  const [stats, setStats] = useState<StatsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!currentBrand) return;
    let aborted = false;
    setLoading(true);
    setError(null);
    fetch(`/api/library/stats?brandId=${currentBrand.id}`)
      .then((r) => r.json())
      .then((data: StatsResponse) => {
        if (aborted) return;
        if (data.error) setError(data.error);
        else setStats(data);
      })
      .catch((err: Error) => !aborted && setError(err.message))
      .finally(() => !aborted && setLoading(false));
    return () => {
      aborted = true;
    };
  }, [currentBrand]);

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="font-display text-3xl italic tracking-tight">Stats</h1>
        <p className="max-w-prose text-sm text-muted-foreground">
          Acceptance rate, approved posts, and rejection signal — last{' '}
          {stats?.windowWeeks ?? 12} weeks of decisions.
        </p>
      </header>

      {error && <div className="text-sm text-red-300">{error}</div>}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <BigStat
          label="Acceptance rate"
          value={formatPct(stats?.overallRate)}
          sub={
            stats
              ? `${stats.acceptedCount} accepted · ${stats.rejectedCount} rejected`
              : '—'
          }
          loading={loading}
        />
        <BigStat
          label="Approved posts"
          value={stats?.approvedPosts ?? '—'}
          sub="lifetime"
          loading={loading}
        />
        <BigStat
          label="Top rejection reason"
          value={stats?.topReasons[0]?.reason ?? '—'}
          sub={
            stats?.topReasons[0]
              ? `${stats.topReasons[0].count} rejection${stats.topReasons[0].count === 1 ? '' : 's'}`
              : 'last 12 weeks'
          }
          loading={loading}
        />
      </div>

      <section className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-5">
        <header className="flex items-baseline justify-between">
          <h2 className="font-display text-lg italic tracking-tight">
            Acceptance rate, week by week
          </h2>
          <span className="text-xs text-muted-foreground">12 weeks</span>
        </header>
        {loading ? (
          <div className="text-sm text-muted-foreground">Loading…</div>
        ) : stats && stats.trend.length > 0 ? (
          <Sparkline trend={stats.trend} />
        ) : (
          <div className="text-sm text-muted-foreground">No data yet.</div>
        )}
      </section>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <section className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-5">
          <h2 className="font-display text-lg italic tracking-tight">By pipeline</h2>
          {loading ? (
            <div className="text-sm text-muted-foreground">Loading…</div>
          ) : stats ? (
            <div className="flex flex-col divide-y divide-border">
              {(['copywriting', 'ideation'] as Pipeline[]).map((p) => {
                const slot = stats.perPipeline[p];
                const total = slot.accepted + slot.rejected;
                return (
                  <div key={p} className="flex items-center justify-between gap-3 py-2 text-sm">
                    <span className="capitalize">{p}</span>
                    <div className="flex items-center gap-3">
                      <span className="text-xs text-muted-foreground">
                        {slot.accepted} / {total} accepted
                      </span>
                      <span className="font-display text-base italic">
                        {formatPct(slot.rate)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : null}
        </section>

        <section className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-5">
          <h2 className="font-display text-lg italic tracking-tight">
            Rejection reasons
          </h2>
          {loading ? (
            <div className="text-sm text-muted-foreground">Loading…</div>
          ) : stats && stats.topReasons.length > 0 ? (
            <div className="flex flex-col gap-2">
              {stats.topReasons.map((r) => {
                const pct =
                  stats.rejectedCount > 0
                    ? (r.count / stats.rejectedCount) * 100
                    : 0;
                return (
                  <div key={r.reason} className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-xs">
                      <span>{r.reason}</span>
                      <span className="text-muted-foreground">{r.count}</span>
                    </div>
                    <div className="h-1 overflow-hidden rounded bg-muted">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${pct}%` }}
                        transition={{ duration: 0.6, ease: 'easeOut' }}
                        className="h-full bg-foreground/60"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="text-sm text-muted-foreground">
              No rejections logged yet.
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function BigStat({
  label,
  value,
  sub,
  loading,
}: {
  label: string;
  value: string | number;
  sub: string;
  loading: boolean;
}) {
  return (
    <div className="flex flex-col gap-1 rounded-lg border border-border bg-surface px-5 py-4">
      <span className="text-xs uppercase tracking-[0.16em] text-muted-foreground">
        {label}
      </span>
      <span
        className={cn(
          'font-display text-3xl italic tracking-tight',
          loading && 'text-muted-foreground/60',
        )}
      >
        {loading ? '…' : value}
      </span>
      <span className="text-[11px] text-muted-foreground/70">{sub}</span>
    </div>
  );
}

function Sparkline({
  trend,
}: {
  trend: Array<{ weekStart: string; accepted: number; rejected: number; rate: number | null }>;
}) {
  const width = 600;
  const height = 80;
  const padX = 8;
  const padY = 12;
  const usableW = width - padX * 2;
  const usableH = height - padY * 2;
  const step = trend.length > 1 ? usableW / (trend.length - 1) : 0;

  const points = trend.map((b, i) => {
    const x = padX + i * step;
    const y =
      b.rate === null
        ? padY + usableH / 2 // float at center for "no data"
        : padY + (1 - b.rate) * usableH;
    return { x, y, hasData: b.rate !== null, week: b.weekStart, rate: b.rate };
  });

  const pathD = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label="Acceptance rate over the last 12 weeks"
      className="h-24 w-full"
      preserveAspectRatio="none"
    >
      {/* Baseline at 50% */}
      <line
        x1={padX}
        x2={width - padX}
        y1={padY + usableH / 2}
        y2={padY + usableH / 2}
        stroke="currentColor"
        strokeOpacity="0.06"
      />
      <path d={pathD} fill="none" stroke="currentColor" strokeOpacity="0.6" strokeWidth="1.5" />
      {points.map((p, i) =>
        p.hasData ? (
          <circle
            key={i}
            cx={p.x}
            cy={p.y}
            r="2.5"
            fill="currentColor"
            opacity="0.9"
          >
            <title>
              {p.week} — {Math.round((p.rate ?? 0) * 100)}%
            </title>
          </circle>
        ) : null,
      )}
    </svg>
  );
}

function formatPct(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—';
  return `${Math.round(value * 100)}%`;
}
