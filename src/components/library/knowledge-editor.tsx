'use client';

import { useEffect, useState } from 'react';
import { useBrand } from '@/components/app-shell/brand-context';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import type { BrandKnowledge, DocType } from '@/lib/supabase/types';

type Props = {
  docType: DocType;
  title: string;
  description: string;
  placeholder?: string;
};

export function KnowledgeEditor({ docType, title, description, placeholder }: Props) {
  const { currentBrand } = useBrand();
  const [content, setContent] = useState('');
  const [original, setOriginal] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!currentBrand) return;
    let aborted = false;
    setLoading(true);
    setError(null);
    fetch(`/api/library/knowledge?brandId=${currentBrand.id}&docType=${docType}`)
      .then((r) => r.json())
      .then((data: { knowledge: BrandKnowledge | null; error?: string }) => {
        if (aborted) return;
        if (data.error) {
          setError(data.error);
        } else {
          const next = data.knowledge?.content ?? '';
          setContent(next);
          setOriginal(next);
          setSavedAt(data.knowledge?.updated_at ?? null);
        }
      })
      .catch((err: Error) => !aborted && setError(err.message))
      .finally(() => !aborted && setLoading(false));
    return () => {
      aborted = true;
    };
  }, [currentBrand, docType]);

  async function save() {
    if (!currentBrand) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch('/api/library/knowledge', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ brandId: currentBrand.id, docType, content }),
      });
      const data: { knowledge: BrandKnowledge | null; error?: string } = await res.json();
      if (!res.ok || data.error) throw new Error(data.error ?? `HTTP ${res.status}`);
      setOriginal(content);
      setSavedAt(data.knowledge?.updated_at ?? new Date().toISOString());
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  }

  const dirty = content !== original;

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="font-display text-3xl italic tracking-tight">{title}</h1>
        <p className="max-w-prose text-sm text-muted-foreground">{description}</p>
      </header>

      <Textarea
        value={content}
        onChange={(e) => setContent(e.target.value)}
        disabled={loading || saving}
        placeholder={placeholder}
        spellCheck
        className="min-h-[480px] resize-y rounded-lg border-border bg-surface px-5 py-4 font-mono text-sm leading-relaxed"
      />

      <div className="flex items-center justify-between gap-4">
        <div className="text-xs text-muted-foreground">
          {error ? (
            <span className="text-red-300">{error}</span>
          ) : loading ? (
            'Loading…'
          ) : dirty ? (
            'Unsaved changes'
          ) : savedAt ? (
            `Saved ${new Date(savedAt).toLocaleString()}`
          ) : (
            'No content yet — paste in markdown above and save.'
          )}
        </div>
        <Button onClick={save} disabled={!dirty || saving || loading}>
          {saving ? 'Saving…' : 'Save'}
        </Button>
      </div>
    </div>
  );
}
