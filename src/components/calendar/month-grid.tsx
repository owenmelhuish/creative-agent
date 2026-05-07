'use client';

import Image from 'next/image';
import { motion } from 'framer-motion';
import { cn } from '@/lib/utils';
import type { ApprovedPost, Brand } from '@/lib/supabase/types';

type Props = {
  year: number;
  month0: number;
  posts: ApprovedPost[];
  brandLookup: Map<string, Brand>;
  loading: boolean;
  onTileClick: (id: string) => void;
};

function isoDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function buildGrid(year: number, month0: number): Date[][] {
  const first = new Date(year, month0, 1);
  const lead = first.getDay();
  const start = new Date(first);
  start.setDate(start.getDate() - lead);
  const weeks: Date[][] = [];
  for (let w = 0; w < 6; w++) {
    const week: Date[] = [];
    for (let d = 0; d < 7; d++) {
      const day = new Date(start);
      day.setDate(start.getDate() + w * 7 + d);
      week.push(day);
    }
    weeks.push(week);
    // Drop the last week if it's entirely outside the month for a tighter grid
    if (w >= 4 && week[0].getMonth() !== month0 && week[6].getMonth() !== month0) {
      weeks.pop();
      break;
    }
  }
  return weeks;
}

export function MonthGrid({ year, month0, posts, brandLookup, loading, onTileClick }: Props) {
  const weeks = buildGrid(year, month0);
  const todayKey = isoDate(new Date());

  const byDay = new Map<string, ApprovedPost[]>();
  for (const p of posts) {
    const list = byDay.get(p.scheduled_for) ?? [];
    list.push(p);
    byDay.set(p.scheduled_for, list);
  }

  return (
    <div
      className={cn(
        'grid grid-cols-7 overflow-hidden rounded-lg border border-border bg-border',
        loading && 'opacity-60',
      )}
      style={{ gap: 1 }}
    >
      {weeks.flat().map((day) => {
        const key = isoDate(day);
        const inMonth = day.getMonth() === month0;
        const isToday = key === todayKey;
        const dayPosts = byDay.get(key) ?? [];
        return (
          <div
            key={key}
            className={cn(
              'flex min-h-[120px] flex-col gap-1.5 bg-background px-2 py-1.5',
              !inMonth && 'bg-background/40',
            )}
          >
            <div className="flex items-center justify-between">
              <span
                className={cn(
                  'font-display text-xs italic',
                  inMonth ? 'text-muted-foreground' : 'text-muted-foreground/40',
                  isToday && 'text-foreground',
                )}
              >
                {day.getDate()}
              </span>
              {isToday && (
                <span className="h-1 w-1 rounded-full bg-foreground" aria-hidden />
              )}
            </div>
            <div className="flex flex-col gap-1">
              {dayPosts.map((p, i) => {
                const brand = brandLookup.get(p.brand_id);
                return (
                  <PostTile
                    key={p.id}
                    post={p}
                    brand={brand ?? null}
                    onClick={() => onTileClick(p.id)}
                    delayIndex={i}
                  />
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function PostTile({
  post,
  brand,
  onClick,
  delayIndex,
}: {
  post: ApprovedPost;
  brand: Brand | null;
  onClick: () => void;
  delayIndex: number;
}) {
  const caption = post.card_data?.caption ?? '';
  const snippet =
    caption.length > 60 ? `${caption.replace(/\s+/g, ' ').slice(0, 60).trim()}…` : caption;
  const imageUrl = post.reference_image_url;

  return (
    <motion.button
      type="button"
      onClick={onClick}
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, delay: Math.min(delayIndex * 0.04, 0.2) }}
      className="group flex w-full items-start gap-2 rounded border border-border/60 bg-surface px-1.5 py-1 text-left text-[11px] transition hover:border-foreground/40"
    >
      {imageUrl ? (
        <span className="relative h-7 w-7 shrink-0 overflow-hidden rounded">
          <Image
            src={imageUrl}
            alt=""
            fill
            sizes="28px"
            className="object-cover"
            unoptimized
          />
        </span>
      ) : (
        <span
          className="h-7 w-7 shrink-0 rounded"
          style={{
            background: brand
              ? `radial-gradient(circle at 30% 30%, ${brand.accent_color}, ${brand.accent_color}66)`
              : 'hsl(var(--muted))',
          }}
        />
      )}
      <span className="min-w-0 flex-1">
        {brand && (
          <span className="flex items-center gap-1 text-[10px] text-muted-foreground">
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{ backgroundColor: brand.accent_color }}
            />
            <span className="truncate">{brand.name}</span>
          </span>
        )}
        <span className="line-clamp-2 leading-snug text-foreground/90">{snippet}</span>
      </span>
    </motion.button>
  );
}
