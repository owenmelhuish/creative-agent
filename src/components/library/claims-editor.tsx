'use client';

import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useBrand } from '@/components/app-shell/brand-context';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import type { ForbiddenClaim } from '@/lib/supabase/types';

export function ClaimsEditor() {
  const { currentBrand } = useBrand();
  const [claims, setClaims] = useState<ForbiddenClaim[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [phrase, setPhrase] = useState('');
  const [pattern, setPattern] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!currentBrand) return;
    let aborted = false;
    setLoading(true);
    fetch(`/api/library/claims?brandId=${currentBrand.id}`)
      .then((r) => r.json())
      .then((data: { claims: ForbiddenClaim[]; error?: string }) => {
        if (aborted) return;
        if (data.error) setError(data.error);
        else setClaims(data.claims ?? []);
      })
      .catch((err: Error) => !aborted && setError(err.message))
      .finally(() => !aborted && setLoading(false));
    return () => {
      aborted = true;
    };
  }, [currentBrand]);

  function localRegexCheck(value: string): string | null {
    if (value.trim().length === 0) return null;
    try {
      new RegExp(value, 'i');
      return null;
    } catch (err) {
      return err instanceof Error ? err.message : 'Invalid regex';
    }
  }

  const patternError = pattern.length > 0 ? localRegexCheck(pattern) : null;

  async function create() {
    if (!currentBrand || phrase.trim().length === 0 || patternError) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/library/claims', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          brandId: currentBrand.id,
          phrase,
          pattern: pattern || null,
          reason: reason || null,
        }),
      });
      const data: { claim?: ForbiddenClaim; error?: string } = await res.json();
      if (!res.ok || !data.claim) throw new Error(data.error ?? `HTTP ${res.status}`);
      setClaims((prev) => [...prev, data.claim!].sort((a, b) => a.phrase.localeCompare(b.phrase)));
      setPhrase('');
      setPattern('');
      setReason('');
      setAdding(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function destroy(id: string) {
    if (!confirm('Delete this forbidden claim?')) return;
    try {
      const res = await fetch(`/api/library/claims/${id}`, { method: 'DELETE' });
      if (!res.ok) {
        const data: { error?: string } = await res.json().catch(() => ({}));
        throw new Error(data.error ?? `HTTP ${res.status}`);
      }
      setClaims((prev) => prev.filter((c) => c.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="font-display text-3xl italic tracking-tight">Forbidden Claims</h1>
        <p className="max-w-prose text-sm text-muted-foreground">
          Phrases the agent must never produce — and a regex column for variants. The
          generation layer scans every output against this list before showing cards.
          Compliance failures here are the safety net for the model itself.
        </p>
      </header>

      {error && <div className="text-sm text-red-300">{error}</div>}

      <div className="overflow-hidden rounded-lg border border-border bg-surface">
        <div className="grid grid-cols-[1.4fr_1fr_2fr_auto] gap-4 border-b border-border px-5 py-3 text-xs uppercase tracking-[0.16em] text-muted-foreground">
          <div>Phrase</div>
          <div>Pattern</div>
          <div>Reason</div>
          <div />
        </div>
        {loading ? (
          <div className="px-5 py-4 text-sm text-muted-foreground">Loading…</div>
        ) : claims.length === 0 ? (
          <div className="px-5 py-4 text-sm text-muted-foreground">No forbidden claims yet.</div>
        ) : (
          <ul className="divide-y divide-border">
            {claims.map((c) => (
              <li
                key={c.id}
                className="grid grid-cols-[1.4fr_1fr_2fr_auto] items-start gap-4 px-5 py-3 text-sm"
              >
                <div className="font-medium tracking-tight">{c.phrase}</div>
                <div className="font-mono text-xs text-muted-foreground">
                  {c.pattern ?? '—'}
                </div>
                <div className="text-muted-foreground">{c.reason ?? '—'}</div>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => destroy(c.id)}
                  aria-label="Delete claim"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {adding ? (
        <div className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-5">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="claim-phrase">Phrase</Label>
            <Input
              id="claim-phrase"
              value={phrase}
              onChange={(e) => setPhrase(e.target.value)}
              placeholder='e.g. "cures the flu"'
              autoFocus
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="claim-pattern">Regex pattern (optional)</Label>
            <Input
              id="claim-pattern"
              value={pattern}
              onChange={(e) => setPattern(e.target.value)}
              placeholder="cure[sd]?\\s+the\\s+flu"
              className="font-mono text-xs"
            />
            {patternError && (
              <div className="text-xs text-red-300">{patternError}</div>
            )}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="claim-reason">Reason (optional)</Label>
            <Textarea
              id="claim-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Why this is off-limits — Health Canada disallows curative claims for natural products."
              rows={3}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setAdding(false)} disabled={submitting}>
              Cancel
            </Button>
            <Button
              onClick={create}
              disabled={
                submitting || phrase.trim().length === 0 || Boolean(patternError)
              }
            >
              {submitting ? 'Saving…' : 'Add claim'}
            </Button>
          </div>
        </div>
      ) : (
        <Button variant="outline" onClick={() => setAdding(true)} className="self-start">
          <Plus className="h-4 w-4" /> Add forbidden claim
        </Button>
      )}
    </div>
  );
}
