'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ImagePlus } from 'lucide-react';
import { useBrand } from '@/components/app-shell/brand-context';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { LeanIntoPicker } from './lean-into-picker';
import { PlannedDateField } from './planned-date-field';
import type { Product } from '@/lib/supabase/types';

export function CopywritingIntake() {
  const router = useRouter();
  const { currentBrand } = useBrand();
  const fileRef = useRef<HTMLInputElement>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [productId, setProductId] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [headline, setHeadline] = useState('');
  const [cta, setCta] = useState('');
  const [objective, setObjective] = useState('');
  const [additionalContext, setAdditionalContext] = useState('');
  const [toneNotes, setToneNotes] = useState('');
  const [leanIntoIds, setLeanIntoIds] = useState<string[]>([]);
  const [plannedDate, setPlannedDate] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!currentBrand) return;
    let aborted = false;
    fetch(`/api/library/products?brandId=${currentBrand.id}`)
      .then((r) => r.json())
      .then((data: { products: Product[] }) => {
        if (!aborted) setProducts(data.products ?? []);
      })
      .catch(() => {
        /* product list is non-blocking; brand may not have any seeded yet */
      });
    return () => {
      aborted = true;
    };
  }, [currentBrand]);

  useEffect(() => {
    if (!file) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  async function submit() {
    if (!currentBrand) return;
    if (!file) {
      setError('Reference creative is required');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append('brandId', currentBrand.id);
      fd.append('pipeline', 'copywriting');
      fd.append('image', file);
      if (productId) fd.append('productId', productId);
      if (headline) fd.append('onImageHeadline', headline);
      if (cta) fd.append('onImageCta', cta);
      if (objective) fd.append('campaignObjective', objective);
      if (additionalContext) fd.append('additionalContext', additionalContext);
      if (toneNotes) fd.append('toneNotes', toneNotes);
      if (plannedDate) fd.append('plannedForDate', plannedDate);
      if (leanIntoIds.length > 0) {
        fd.append('leanIntoReferenceIds', JSON.stringify(leanIntoIds));
      }

      const res = await fetch('/api/sessions', { method: 'POST', body: fd });
      const data: { session?: { id: string }; error?: string } = await res.json();
      if (!res.ok || !data.session) throw new Error(data.error ?? `HTTP ${res.status}`);
      router.push(`/sessions/${data.session.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setSubmitting(false);
    }
  }

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-2">
        <p className="font-display text-xs italic uppercase tracking-[0.22em] text-muted-foreground">
          Stage 2 — Copywriting Brief{currentBrand ? ` · ${currentBrand.name}` : ''}
        </p>
        <h1 className="font-display text-4xl italic tracking-tight">
          Tell us what you need a caption for.
        </h1>
      </header>

      <div className="grid grid-cols-1 gap-8 md:grid-cols-[280px_1fr]">
        <div className="flex flex-col gap-3">
          <Label>Reference creative</Label>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className={cn(
              'relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-md border border-dashed border-border bg-surface text-xs text-muted-foreground transition hover:border-foreground/40',
            )}
            disabled={submitting}
          >
            {previewUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={previewUrl} alt="" className="h-full w-full object-cover" />
            ) : (
              <span className="flex flex-col items-center gap-2 px-4 text-center">
                <ImagePlus className="h-5 w-5" />
                Click to choose the creative
                <span className="text-[10px] text-muted-foreground/70">
                  JPG / PNG / WebP, ≤ 12MB
                </span>
              </span>
            )}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
        </div>

        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="i-headline">On-image headline</Label>
              <Input
                id="i-headline"
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
                placeholder="What's printed on the creative"
                disabled={submitting}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="i-cta">On-image CTA</Label>
              <Input
                id="i-cta"
                value={cta}
                onChange={(e) => setCta(e.target.value)}
                placeholder='e.g. "Shop now"'
                disabled={submitting}
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="i-product">Product focus</Label>
            <select
              id="i-product"
              value={productId}
              onChange={(e) => setProductId(e.target.value)}
              disabled={submitting || products.length === 0}
              className="h-9 rounded-md border border-border bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
            >
              <option value="">
                {products.length === 0 ? 'No products seeded yet' : 'Select a product'}
              </option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="i-objective">Campaign objective</Label>
            <Input
              id="i-objective"
              value={objective}
              onChange={(e) => setObjective(e.target.value)}
              placeholder="What's this post trying to do?"
              disabled={submitting}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="i-tone">Tone notes for this post</Label>
            <Textarea
              id="i-tone"
              value={toneNotes}
              onChange={(e) => setToneNotes(e.target.value)}
              rows={2}
              placeholder='Overrides the default voice — e.g. "more playful than usual", "strictly editorial, no humour"'
              disabled={submitting}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="i-context">Additional context</Label>
            <Textarea
              id="i-context"
              value={additionalContext}
              onChange={(e) => setAdditionalContext(e.target.value)}
              rows={4}
              placeholder="Anything else the agent should know — campaign tone, things to avoid…"
              disabled={submitting}
            />
          </div>

          <div className="flex flex-col gap-2">
            <Label>Planned to go live</Label>
            {currentBrand && (
              <PlannedDateField
                value={plannedDate}
                accentColor={currentBrand.accent_color}
                disabled={submitting}
                onChange={setPlannedDate}
              />
            )}
          </div>

          <div className="flex flex-col gap-2">
            <Label>Lean into these references</Label>
            <p className="text-xs text-muted-foreground">
              Optional — pick up to 3 past posts whose energy you want this generation to channel.
            </p>
            {currentBrand && (
              <LeanIntoPicker
                brandId={currentBrand.id}
                value={leanIntoIds}
                disabled={submitting}
                onChange={setLeanIntoIds}
              />
            )}
          </div>
        </div>
      </div>

      {error && <div className="text-sm text-red-300">{error}</div>}

      <div className="flex items-center justify-end gap-3">
        <Button variant="ghost" disabled={submitting} onClick={() => router.back()}>
          Back
        </Button>
        <Button onClick={submit} disabled={submitting || !file || !currentBrand}>
          {submitting ? 'Starting session…' : 'Continue'}
        </Button>
      </div>
    </div>
  );
}
