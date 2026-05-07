'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

export const REJECTION_REASONS = [
  'Off voice',
  'Boring / generic',
  'Compliance concern',
  "Doesn't fit campaign",
  'Wrong format',
] as const;

type Props = {
  onPick: (reason: string) => void;
  onCancel: () => void;
};

export function RejectionChips({ onPick, onCancel }: Props) {
  const [otherMode, setOtherMode] = useState(false);
  const [otherText, setOtherText] = useState('');

  return (
    <motion.div
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: 'auto' }}
      exit={{ opacity: 0, height: 0 }}
      transition={{ duration: 0.25 }}
      className="overflow-hidden border-t border-border"
    >
      <div className="flex flex-col gap-3 p-4">
        <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
          Why this one didn't land
        </p>
        {!otherMode ? (
          <div className="flex flex-wrap gap-2">
            {REJECTION_REASONS.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => onPick(r)}
                className={cn(
                  'rounded-full border border-border px-3 py-1 text-xs transition',
                  'hover:border-foreground/40 hover:bg-muted',
                )}
              >
                {r}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setOtherMode(true)}
              className={cn(
                'rounded-full border border-dashed border-border px-3 py-1 text-xs text-muted-foreground transition',
                'hover:border-foreground/40 hover:text-foreground',
              )}
            >
              Other…
            </button>
            <button
              type="button"
              onClick={onCancel}
              className="ml-auto text-[11px] text-muted-foreground hover:text-foreground"
            >
              Cancel
            </button>
          </div>
        ) : (
          <div className="flex gap-2">
            <Input
              value={otherText}
              onChange={(e) => setOtherText(e.target.value)}
              placeholder="In your words…"
              autoFocus
              onKeyDown={(e) => {
                if (e.key === 'Enter' && otherText.trim().length > 0) {
                  onPick(otherText.trim());
                }
              }}
            />
            <Button
              size="sm"
              onClick={() => otherText.trim().length > 0 && onPick(otherText.trim())}
              disabled={otherText.trim().length === 0}
            >
              Save
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setOtherMode(false);
                setOtherText('');
              }}
            >
              Back
            </Button>
          </div>
        )}
      </div>
    </motion.div>
  );
}
