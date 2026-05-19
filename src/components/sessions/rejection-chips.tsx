'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { RefreshCw, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';

export const REJECTION_REASONS = [
  'Off voice',
  'Boring / generic',
  'Compliance concern',
  "Doesn't fit campaign",
  'Wrong format',
] as const;

type Props = {
  onReject: (reason: string) => void;
  onRegenerate: (feedback: string) => void;
  onCancel: () => void;
  busy?: boolean;
};

/**
 * Per-card rejection panel.
 *
 * Operator can either:
 *   1. Pick a chip / type free-text → "Just reject" (drops this card,
 *      kept-card moves toward accept).
 *   2. Pick a chip / type free-text → "Reject + regenerate" (logs the
 *      reason as feedback, asks the agent for a fresh card at this
 *      position while keeping the other card untouched).
 */
export function RejectionChips({ onReject, onRegenerate, onCancel, busy }: Props) {
  const [text, setText] = useState('');

  function pickChip(reason: string) {
    setText((prev) => (prev.length === 0 ? reason : `${prev}\n${reason}`));
  }

  const value = text.trim();
  const canSubmit = value.length > 0 && !busy;

  return (
    <motion.div
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: 'auto' }}
      exit={{ opacity: 0, height: 0 }}
      transition={{ duration: 0.25 }}
      className="overflow-hidden border-t border-border"
    >
      <div className="flex flex-col gap-3 p-4">
        <div className="flex items-center justify-between">
          <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
            Why this one didn't land
          </p>
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="text-[11px] text-muted-foreground hover:text-foreground disabled:opacity-50"
          >
            Cancel
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          {REJECTION_REASONS.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => pickChip(r)}
              disabled={busy}
              className={cn(
                'rounded-full border border-border px-3 py-1 text-xs transition',
                'hover:border-foreground/40 hover:bg-muted disabled:opacity-50',
              )}
            >
              {r}
            </button>
          ))}
        </div>
        <Textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={3}
          placeholder="In your words — what didn't land, what direction to push instead. (Required for regenerate; for a quick reject, a chip is enough.)"
          disabled={busy}
          className="text-xs"
        />
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => canSubmit && onReject(value)}
            disabled={!canSubmit}
          >
            <X className="h-4 w-4" /> Just reject
          </Button>
          <Button size="sm" onClick={() => canSubmit && onRegenerate(value)} disabled={!canSubmit}>
            <RefreshCw className={busy ? 'h-4 w-4 animate-spin' : 'h-4 w-4'} />
            {busy ? 'Regenerating…' : 'Reject + regenerate'}
          </Button>
        </div>
      </div>
    </motion.div>
  );
}
