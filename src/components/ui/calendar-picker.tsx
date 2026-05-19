'use client';

import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';

type Props = {
  value: string; // YYYY-MM-DD
  minDate?: string; // YYYY-MM-DD (inclusive)
  accentColor?: string;
  scheduledDates?: string[]; // dots on days that already have posts
  onSelect: (date: string) => void;
};

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/**
 * Compact month-grid date picker. Editorial dark; click a day to pick.
 * Past days are disabled; today is outlined; brand-accent fill marks the
 * selected day. Optional `scheduledDates` dots show pre-existing posts.
 */
export function CalendarPicker({
  value,
  minDate,
  accentColor,
  scheduledDates,
  onSelect,
}: Props) {
  const valueDate = parseISO(value);
  const todayIso = toIso(new Date());
  const minIso = minDate ?? todayIso;

  const [cursor, setCursor] = useState<{ year: number; month: number }>({
    year: valueDate.getFullYear(),
    month: valueDate.getMonth(),
  });

  const scheduledSet = useMemo(
    () => new Set(scheduledDates ?? []),
    [scheduledDates],
  );

  const days = useMemo(() => buildMonthGrid(cursor.year, cursor.month), [cursor]);
  const monthName = new Date(cursor.year, cursor.month, 1).toLocaleString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  function step(delta: number) {
    setCursor((prev) => {
      const d = new Date(prev.year, prev.month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });
  }

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border bg-background/40 p-3">
      <header className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => step(-1)}
          className="grid h-7 w-7 place-items-center rounded-full text-muted-foreground transition hover:bg-muted hover:text-foreground"
          aria-label="Previous month"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <p className="font-display text-sm italic tracking-tight">{monthName}</p>
        <button
          type="button"
          onClick={() => step(1)}
          className="grid h-7 w-7 place-items-center rounded-full text-muted-foreground transition hover:bg-muted hover:text-foreground"
          aria-label="Next month"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </header>
      <div className="grid grid-cols-7 gap-y-1 text-center text-[10px] uppercase tracking-[0.16em] text-muted-foreground/70">
        {WEEKDAYS.map((d) => (
          <div key={d}>{d.slice(0, 1)}</div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {days.map((day) => {
          if (!day) return <div key={Math.random()} />;
          const iso = toIso(day);
          const isSelected = iso === value;
          const isToday = iso === todayIso;
          const isPast = iso < minIso;
          const hasScheduled = scheduledSet.has(iso);
          const inCurrentMonth = day.getMonth() === cursor.month;
          return (
            <button
              key={iso}
              type="button"
              disabled={isPast}
              onClick={() => onSelect(iso)}
              className={cn(
                'relative h-9 rounded-md text-xs transition',
                'disabled:cursor-not-allowed disabled:opacity-25',
                !isSelected && !isPast && 'hover:bg-muted',
                isSelected && 'text-background',
                !inCurrentMonth && !isSelected && 'text-muted-foreground/50',
                inCurrentMonth && !isSelected && 'text-foreground',
                isToday && !isSelected && 'ring-1 ring-foreground/30',
              )}
              style={
                isSelected
                  ? {
                      backgroundColor: accentColor ?? '#f5f5f5',
                      color: '#0a0a0a',
                    }
                  : undefined
              }
            >
              <span>{day.getDate()}</span>
              {hasScheduled && !isSelected && (
                <span
                  aria-hidden
                  className="absolute bottom-1 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full"
                  style={{ backgroundColor: accentColor ?? '#a1a1aa' }}
                />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function toIso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseISO(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

function buildMonthGrid(year: number, month: number): (Date | null)[] {
  const first = new Date(year, month, 1);
  const startWeekday = first.getDay(); // 0=Sun
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: (Date | null)[] = [];
  // Leading days from previous month (for visual continuity).
  for (let i = startWeekday - 1; i >= 0; i--) {
    cells.push(new Date(year, month, -i));
  }
  for (let d = 1; d <= daysInMonth; d++) cells.push(new Date(year, month, d));
  // Trailing days to fill the last row.
  while (cells.length % 7 !== 0) {
    const next = new Date(year, month, daysInMonth + (cells.length - startWeekday - daysInMonth) + 1);
    cells.push(next);
  }
  return cells;
}
