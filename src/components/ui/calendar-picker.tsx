'use client';

import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';

type CommonProps = {
  minDate?: string;
  accentColor?: string;
  scheduledDates?: string[];
  /** Visual scale. 'compact' (default) for inline contexts, 'large' for hero pickers. */
  size?: 'compact' | 'large';
};

type SingleProps = CommonProps & {
  multiple?: false;
  value: string;
  onSelect: (date: string) => void;
};

type MultiProps = CommonProps & {
  multiple: true;
  values: string[];
  onToggle: (date: string) => void;
};

type Props = SingleProps | MultiProps;

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/**
 * Compact month-grid date picker. Editorial dark; click a day to pick.
 * Past days are disabled; today is outlined; brand-accent fill marks the
 * selected day. Optional `scheduledDates` dots show pre-existing posts.
 *
 * Two modes:
 *   - Single (default): `value` + `onSelect` — one date at a time.
 *   - Multi (`multiple={true}`): `values` + `onToggle` — clicking adds /
 *     removes from a list; all selected dates are highlighted.
 */
export function CalendarPicker(props: Props) {
  const todayIso = toIso(new Date());
  const minIso = props.minDate ?? todayIso;
  const selectedSet = useMemo(
    () => new Set(props.multiple ? props.values : [props.value]),
    [props],
  );

  // Cursor follows the most recently selected date in either mode.
  const anchorIso =
    props.multiple && props.values.length > 0
      ? props.values[props.values.length - 1]
      : !props.multiple
        ? props.value
        : todayIso;
  const anchorDate = parseISO(anchorIso);
  const [cursor, setCursor] = useState<{ year: number; month: number }>({
    year: anchorDate.getFullYear(),
    month: anchorDate.getMonth(),
  });

  const scheduledSet = useMemo(
    () => new Set(props.scheduledDates ?? []),
    [props.scheduledDates],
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

  const large = props.size === 'large';

  return (
    <div
      className={cn(
        'flex flex-col rounded-2xl border border-border bg-background/40',
        large ? 'gap-5 p-6' : 'gap-3 p-3',
      )}
    >
      <header className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => step(-1)}
          className={cn(
            'grid place-items-center rounded-full text-muted-foreground transition hover:bg-muted hover:text-foreground',
            large ? 'h-9 w-9' : 'h-7 w-7',
          )}
          aria-label="Previous month"
        >
          <ChevronLeft className={large ? 'h-5 w-5' : 'h-4 w-4'} />
        </button>
        <p
          className={cn(
            'font-display italic tracking-tight',
            large ? 'text-2xl' : 'text-sm',
          )}
        >
          {monthName}
        </p>
        <button
          type="button"
          onClick={() => step(1)}
          className={cn(
            'grid place-items-center rounded-full text-muted-foreground transition hover:bg-muted hover:text-foreground',
            large ? 'h-9 w-9' : 'h-7 w-7',
          )}
          aria-label="Next month"
        >
          <ChevronRight className={large ? 'h-5 w-5' : 'h-4 w-4'} />
        </button>
      </header>
      <div
        className={cn(
          'grid grid-cols-7 gap-y-1 text-center uppercase tracking-[0.18em] text-muted-foreground/70',
          large ? 'text-[11px]' : 'text-[10px]',
        )}
      >
        {WEEKDAYS.map((d) => (
          <div key={d}>{large ? d.slice(0, 3) : d.slice(0, 1)}</div>
        ))}
      </div>
      <div className={cn('grid grid-cols-7', large ? 'gap-2' : 'gap-1')}>
        {days.map((day, idx) => {
          if (!day) return <div key={`empty-${idx}`} />;
          const iso = toIso(day);
          const isSelected = selectedSet.has(iso);
          const isToday = iso === todayIso;
          const isPast = iso < minIso;
          const hasScheduled = scheduledSet.has(iso);
          const inCurrentMonth = day.getMonth() === cursor.month;
          return (
            <button
              key={iso}
              type="button"
              disabled={isPast}
              onClick={() =>
                props.multiple ? props.onToggle(iso) : props.onSelect(iso)
              }
              className={cn(
                'relative rounded-lg transition',
                'disabled:cursor-not-allowed disabled:opacity-25',
                large ? 'h-16 text-base font-medium' : 'h-9 text-xs',
                !isSelected && !isPast && 'hover:bg-muted',
                isSelected && 'text-background',
                !inCurrentMonth && !isSelected && 'text-muted-foreground/40',
                inCurrentMonth && !isSelected && 'text-foreground',
                isToday && !isSelected && 'ring-1 ring-foreground/30',
              )}
              style={
                isSelected
                  ? {
                      backgroundColor: props.accentColor ?? '#f5f5f5',
                      color: '#0a0a0a',
                    }
                  : undefined
              }
            >
              <span>{day.getDate()}</span>
              {hasScheduled && !isSelected && (
                <span
                  aria-hidden
                  className={cn(
                    'absolute left-1/2 -translate-x-1/2 rounded-full',
                    large ? 'bottom-2 h-1.5 w-1.5' : 'bottom-1 h-1 w-1',
                  )}
                  style={{ backgroundColor: props.accentColor ?? '#a1a1aa' }}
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
