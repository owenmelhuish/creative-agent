'use client';

import { useState } from 'react';
import { CalendarDays, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CalendarPicker } from '@/components/ui/calendar-picker';
import { Dialog } from '@/components/ui/dialog';

type Props = {
  value: string | null;
  accentColor?: string;
  disabled?: boolean;
  onChange: (date: string | null) => void;
};

/**
 * Optional "planned to go live" date selector. Click → modal calendar →
 * confirm. The agent factors seasonality / holidays / cadence around the
 * picked date when generating.
 */
export function PlannedDateField({ value, accentColor, disabled, onChange }: Props) {
  const today = new Date().toISOString().slice(0, 10);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<string>(value ?? today);

  function openDialog() {
    setDraft(value ?? today);
    setOpen(true);
  }

  return (
    <>
      {value ? (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={openDialog}
            disabled={disabled}
            className="flex items-center gap-2 rounded-md border border-border bg-surface px-3 py-1.5 text-sm transition hover:border-foreground/40 disabled:opacity-50"
          >
            <CalendarDays className="h-4 w-4 text-muted-foreground" />
            {formatPretty(value)}
          </button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => onChange(null)}
            disabled={disabled}
            aria-label="Clear date"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      ) : (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={openDialog}
          disabled={disabled}
          className="self-start"
        >
          <CalendarDays className="h-4 w-4" /> Add a target date
        </Button>
      )}

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Planned to go live"
        description="Optional. The agent factors in seasonality, holidays, and the post's weekday context."
        size="md"
      >
        <div className="flex flex-col gap-4">
          <CalendarPicker
            value={draft}
            minDate={today}
            accentColor={accentColor}
            onSelect={setDraft}
          />
          <div className="flex justify-end gap-2 border-t border-border pt-3">
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                onChange(draft);
                setOpen(false);
              }}
            >
              Use this date
            </Button>
          </div>
        </div>
      </Dialog>
    </>
  );
}

function formatPretty(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'long',
    day: 'numeric',
  });
}
