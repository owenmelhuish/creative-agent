'use client';

import { useEffect, useState } from 'react';
import { Trash2, Plus } from 'lucide-react';
import { useBrand } from '@/components/app-shell/brand-context';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import type { Product } from '@/lib/supabase/types';

export function ProductsEditor() {
  const { currentBrand } = useBrand();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [draftDescription, setDraftDescription] = useState('');
  const [draftKeyClaims, setDraftKeyClaims] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!currentBrand) return;
    let aborted = false;
    setLoading(true);
    fetch(`/api/library/products?brandId=${currentBrand.id}`)
      .then((r) => r.json())
      .then((data: { products: Product[]; error?: string }) => {
        if (aborted) return;
        if (data.error) setError(data.error);
        else setProducts(data.products ?? []);
      })
      .catch((err: Error) => !aborted && setError(err.message))
      .finally(() => !aborted && setLoading(false));
    return () => {
      aborted = true;
    };
  }, [currentBrand]);

  async function create() {
    if (!currentBrand || draftName.trim().length === 0) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/library/products', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          brandId: currentBrand.id,
          name: draftName,
          description: draftDescription,
          keyClaims: draftKeyClaims,
        }),
      });
      const data: { product?: Product; error?: string } = await res.json();
      if (!res.ok || !data.product) throw new Error(data.error ?? `HTTP ${res.status}`);
      setProducts((prev) => [...prev, data.product!].sort((a, b) => a.name.localeCompare(b.name)));
      setDraftName('');
      setDraftDescription('');
      setDraftKeyClaims('');
      setAdding(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function destroy(id: string) {
    if (!confirm('Delete this product?')) return;
    setError(null);
    try {
      const res = await fetch(`/api/library/products/${id}`, { method: 'DELETE' });
      if (!res.ok) {
        const data: { error?: string } = await res.json().catch(() => ({}));
        throw new Error(data.error ?? `HTTP ${res.status}`);
      }
      setProducts((prev) => prev.filter((p) => p.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="font-display text-3xl italic tracking-tight">Products</h1>
        <p className="max-w-prose text-sm text-muted-foreground">
          The list that populates the Product Focus dropdown in every intake form.
          Each product carries its description and the approved key-claim language.
        </p>
      </header>

      {error && <div className="text-sm text-red-300">{error}</div>}

      <div className="flex flex-col divide-y divide-border rounded-lg border border-border bg-surface">
        {loading ? (
          <div className="px-5 py-4 text-sm text-muted-foreground">Loading…</div>
        ) : products.length === 0 ? (
          <div className="px-5 py-4 text-sm text-muted-foreground">No products yet.</div>
        ) : (
          products.map((p) => (
            <div key={p.id} className="flex items-start justify-between gap-6 px-5 py-4">
              <div className="min-w-0 flex-1">
                <div className="font-medium tracking-tight">{p.name}</div>
                {p.description && (
                  <div className="mt-1 text-sm text-muted-foreground">{p.description}</div>
                )}
                {p.key_claims && (
                  <pre className="mt-3 whitespace-pre-wrap font-mono text-xs text-muted-foreground/80">
                    {p.key_claims}
                  </pre>
                )}
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => destroy(p.id)}
                aria-label="Delete product"
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))
        )}
      </div>

      {adding ? (
        <div className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-5">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="product-name">Name</Label>
            <Input
              id="product-name"
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              placeholder="e.g. Sambucol Black Elderberry Liquid"
              autoFocus
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="product-description">Description</Label>
            <Textarea
              id="product-description"
              value={draftDescription}
              onChange={(e) => setDraftDescription(e.target.value)}
              placeholder="Short description of what this product is."
              rows={3}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="product-claims">Key claims (markdown list)</Label>
            <Textarea
              id="product-claims"
              value={draftKeyClaims}
              onChange={(e) => setDraftKeyClaims(e.target.value)}
              placeholder={'- Helps reduce duration of cold symptoms\n- Backed by clinical research'}
              rows={5}
              className="font-mono text-xs"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setAdding(false)} disabled={submitting}>
              Cancel
            </Button>
            <Button onClick={create} disabled={submitting || draftName.trim().length === 0}>
              {submitting ? 'Saving…' : 'Add product'}
            </Button>
          </div>
        </div>
      ) : (
        <Button variant="outline" onClick={() => setAdding(true)} className="self-start">
          <Plus className="h-4 w-4" /> Add product
        </Button>
      )}
    </div>
  );
}
