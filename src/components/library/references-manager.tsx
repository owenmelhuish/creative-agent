'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { ImagePlus, Trash2, X } from 'lucide-react';
import { useBrand } from '@/components/app-shell/brand-context';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import type { ReferencePost } from '@/lib/supabase/types';

const MAX_CANONICAL = 15;
const RECOMMENDED_MIN = 12;

export function ReferencesManager() {
  const { currentBrand } = useBrand();
  const [refs, setRefs] = useState<ReferencePost[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showUpload, setShowUpload] = useState(false);
  const [pendingToggle, setPendingToggle] = useState<string | null>(null);

  useEffect(() => {
    if (!currentBrand) return;
    let aborted = false;
    setLoading(true);
    fetch(`/api/library/references?brandId=${currentBrand.id}`)
      .then((r) => r.json())
      .then((data: { references: ReferencePost[]; error?: string }) => {
        if (aborted) return;
        if (data.error) setError(data.error);
        else setRefs(data.references ?? []);
      })
      .catch((err: Error) => !aborted && setError(err.message))
      .finally(() => !aborted && setLoading(false));
    return () => {
      aborted = true;
    };
  }, [currentBrand]);

  function onCreated(post: ReferencePost) {
    setRefs((prev) => [post, ...prev]);
    setShowUpload(false);
  }

  async function toggleCanonical(post: ReferencePost) {
    setPendingToggle(post.id);
    setError(null);
    try {
      const res = await fetch(`/api/library/references/${post.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isCanonical: !post.is_canonical_example }),
      });
      const data: { reference?: ReferencePost; error?: string } = await res.json();
      if (!res.ok || !data.reference) throw new Error(data.error ?? `HTTP ${res.status}`);
      setRefs((prev) => prev.map((r) => (r.id === post.id ? data.reference! : r)));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setPendingToggle(null);
    }
  }

  async function destroy(post: ReferencePost) {
    if (!confirm('Delete this reference post? The image stays in storage.')) return;
    try {
      const res = await fetch(`/api/library/references/${post.id}`, { method: 'DELETE' });
      if (!res.ok) {
        const data: { error?: string } = await res.json().catch(() => ({}));
        throw new Error(data.error ?? `HTTP ${res.status}`);
      }
      setRefs((prev) => prev.filter((r) => r.id !== post.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  const canonicalCount = refs.filter((r) => r.is_canonical_example).length;

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="font-display text-3xl italic tracking-tight">Reference Posts</h1>
        <p className="max-w-prose text-sm text-muted-foreground">
          Past posts the agent studies. Mark{' '}
          <span className="text-foreground">{RECOMMENDED_MIN}–{MAX_CANONICAL}</span>{' '}
          as canonical examples — those are sent into every generation as
          individual vision inputs and composed into the brand grid.
        </p>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-border bg-surface px-5 py-3 text-sm">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
          <Stat label="Total" value={refs.length} />
          <Stat
            label="Canonical"
            value={`${canonicalCount} / ${MAX_CANONICAL}`}
            warn={canonicalCount > MAX_CANONICAL}
            ok={canonicalCount >= RECOMMENDED_MIN && canonicalCount <= MAX_CANONICAL}
          />
        </div>
        <Button
          variant={showUpload ? 'ghost' : 'default'}
          onClick={() => setShowUpload((s) => !s)}
        >
          {showUpload ? (
            <>
              <X className="h-4 w-4" /> Cancel
            </>
          ) : (
            <>
              <ImagePlus className="h-4 w-4" /> Upload reference
            </>
          )}
        </Button>
      </div>

      {error && <div className="text-sm text-red-300">{error}</div>}

      {showUpload && currentBrand && (
        <ReferenceUploadForm
          brandId={currentBrand.id}
          onCreated={onCreated}
          onCancel={() => setShowUpload(false)}
        />
      )}

      {loading ? (
        <div className="text-sm text-muted-foreground">Loading reference posts…</div>
      ) : refs.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border bg-surface px-6 py-10 text-center text-sm text-muted-foreground">
          No reference posts yet. Upload your first.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {refs.map((post) => (
            <ReferenceCard
              key={post.id}
              post={post}
              pending={pendingToggle === post.id}
              onToggleCanonical={() => toggleCanonical(post)}
              onDelete={() => destroy(post)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function Stat({
  label,
  value,
  warn,
  ok,
}: {
  label: string;
  value: number | string;
  warn?: boolean;
  ok?: boolean;
}) {
  return (
    <div className="flex items-baseline gap-2">
      <span className="text-xs uppercase tracking-[0.16em] text-muted-foreground">
        {label}
      </span>
      <span
        className={cn(
          'font-medium tracking-tight',
          warn && 'text-amber-300',
          ok && 'text-emerald-300',
        )}
      >
        {value}
      </span>
    </div>
  );
}

function ReferenceCard({
  post,
  pending,
  onToggleCanonical,
  onDelete,
}: {
  post: ReferencePost;
  pending: boolean;
  onToggleCanonical: () => void;
  onDelete: () => void;
}) {
  return (
    <article className="flex flex-col overflow-hidden rounded-lg border border-border bg-surface">
      <div className="relative aspect-square w-full bg-muted">
        <Image
          src={post.reference_image_url}
          alt=""
          fill
          sizes="(max-width: 768px) 100vw, (max-width: 1280px) 50vw, 33vw"
          className="object-cover"
          unoptimized
        />
      </div>
      <div className="flex flex-1 flex-col gap-3 p-4">
        {(post.on_image_headline || post.on_image_cta) && (
          <div className="font-display text-sm italic leading-snug text-foreground">
            {post.on_image_headline}
            {post.on_image_headline && post.on_image_cta && ' · '}
            {post.on_image_cta && (
              <span className="not-italic font-sans text-xs uppercase tracking-[0.18em] text-muted-foreground">
                {post.on_image_cta}
              </span>
            )}
          </div>
        )}
        <p className="line-clamp-4 whitespace-pre-line text-xs leading-relaxed text-muted-foreground">
          {post.caption}
        </p>
        {post.hashtags.length > 0 && (
          <div className="flex flex-wrap gap-1.5 text-[11px] text-sky-400/80">
            {post.hashtags.slice(0, 6).map((h) => (
              <span key={h}>#{h}</span>
            ))}
            {post.hashtags.length > 6 && (
              <span className="text-muted-foreground">+{post.hashtags.length - 6}</span>
            )}
          </div>
        )}
        <div className="mt-auto flex items-center justify-between border-t border-border pt-3">
          <label className="flex cursor-pointer items-center gap-2 text-xs">
            <Switch
              checked={post.is_canonical_example}
              onCheckedChange={onToggleCanonical}
              disabled={pending}
              aria-label="Toggle canonical example"
            />
            <span className="text-muted-foreground">Canonical</span>
          </label>
          <Button variant="ghost" size="icon" onClick={onDelete} aria-label="Delete">
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </article>
  );
}

function ReferenceUploadForm({
  brandId,
  onCreated,
  onCancel,
}: {
  brandId: string;
  onCreated: (post: ReferencePost) => void;
  onCancel: () => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [headline, setHeadline] = useState('');
  const [cta, setCta] = useState('');
  const [caption, setCaption] = useState('');
  const [hashtags, setHashtags] = useState('');
  const [creativeDirection, setCreativeDirection] = useState('');
  const [notes, setNotes] = useState('');
  const [canonical, setCanonical] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState<string | null>(null);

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
    if (!file) {
      setErr('Image is required');
      return;
    }
    if (caption.trim().length === 0) {
      setErr('Caption is required');
      return;
    }
    if (hashtags.trim().length === 0) {
      setErr('At least one hashtag is required');
      return;
    }
    setSubmitting(true);
    setErr(null);
    try {
      const fd = new FormData();
      fd.append('brandId', brandId);
      fd.append('image', file);
      fd.append('caption', caption);
      fd.append('hashtags', hashtags);
      fd.append('source', 'seeded');
      if (headline) fd.append('onImageHeadline', headline);
      if (cta) fd.append('onImageCta', cta);
      if (creativeDirection) fd.append('creativeDirection', creativeDirection);
      if (notes) fd.append('notes', notes);
      if (canonical) fd.append('isCanonical', 'true');

      const res = await fetch('/api/library/references', { method: 'POST', body: fd });
      const data: { reference?: ReferencePost; error?: string } = await res.json();
      if (!res.ok || !data.reference) throw new Error(data.error ?? `HTTP ${res.status}`);
      onCreated(data.reference);
    } catch (error) {
      setErr(error instanceof Error ? error.message : String(error));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="grid grid-cols-1 gap-6 rounded-lg border border-border bg-surface p-5 md:grid-cols-[260px_1fr]">
      <div className="flex flex-col gap-3">
        <Label>Image</Label>
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className={cn(
            'relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-md border border-dashed border-border bg-background text-xs text-muted-foreground transition hover:border-foreground/40',
          )}
        >
          {previewUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={previewUrl} alt="" className="h-full w-full object-cover" />
          ) : (
            <span className="flex flex-col items-center gap-2 px-4 text-center">
              <ImagePlus className="h-5 w-5" />
              Click to choose an image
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
        <label className="flex cursor-pointer items-center gap-2 text-xs">
          <Switch
            checked={canonical}
            onCheckedChange={setCanonical}
            aria-label="Mark as canonical example"
          />
          <span className="text-muted-foreground">Canonical example</span>
        </label>
      </div>

      <div className="flex flex-col gap-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="ref-headline">On-image headline</Label>
            <Input
              id="ref-headline"
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
              placeholder="optional"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="ref-cta">On-image CTA</Label>
            <Input
              id="ref-cta"
              value={cta}
              onChange={(e) => setCta(e.target.value)}
              placeholder="optional"
            />
          </div>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="ref-caption">Caption</Label>
          <Textarea
            id="ref-caption"
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            rows={4}
            placeholder="The IG caption as posted, with line breaks."
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="ref-hashtags">Hashtags</Label>
          <Input
            id="ref-hashtags"
            value={hashtags}
            onChange={(e) => setHashtags(e.target.value)}
            placeholder="elderberry coldseason canadianwellness"
            className="font-mono text-xs"
          />
          <span className="text-[11px] text-muted-foreground">
            Space- or comma-separated. Hashes optional — they'll be stripped.
          </span>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="ref-direction">Creative direction</Label>
          <Textarea
            id="ref-direction"
            value={creativeDirection}
            onChange={(e) => setCreativeDirection(e.target.value)}
            rows={3}
            placeholder="optional — what was the direction the designer was working from?"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="ref-notes">Notes</Label>
          <Input
            id="ref-notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder='optional — e.g. "high performer", "winter campaign"'
          />
        </div>

        {err && <div className="text-sm text-red-300">{err}</div>}

        <div className="flex justify-end gap-2 pt-1">
          <Button variant="ghost" onClick={onCancel} disabled={submitting}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={submitting}>
            {submitting ? 'Uploading…' : 'Save reference'}
          </Button>
        </div>
      </div>
    </div>
  );
}
