'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { AnimatePresence, motion } from 'framer-motion';
import { ExternalLink, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { ApprovedPost, Brand } from '@/lib/supabase/types';

type Props = {
  post: ApprovedPost | null;
  brand: Brand | null;
  onClose: () => void;
  onChanged: () => void;
};

export function PostDrawer({ post, brand, onClose, onChanged }: Props) {
  const [editingDate, setEditingDate] = useState(false);
  const [draftDate, setDraftDate] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!post) return;
    setDraftDate(post.scheduled_for);
    setEditingDate(false);
    setError(null);
  }, [post?.id, post?.scheduled_for, post]);

  useEffect(() => {
    if (!post) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [post, onClose]);

  async function reschedule() {
    if (!post) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/calendar/posts/${post.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date: draftDate }),
      });
      const data: { error?: string } = await res.json();
      if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
      setEditingDate(false);
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function unschedule() {
    if (!post) return;
    if (!confirm('Unschedule this post? The session record stays; only the calendar entry is removed.')) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/calendar/posts/${post.id}`, { method: 'DELETE' });
      if (!res.ok) {
        const data: { error?: string } = await res.json().catch(() => ({}));
        throw new Error(data.error ?? `HTTP ${res.status}`);
      }
      onClose();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AnimatePresence>
      {post && (
        <>
          <motion.div
            key="overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="fixed inset-0 z-40 bg-black/50 backdrop-blur-[2px]"
          />
          <motion.aside
            key="drawer"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 28, stiffness: 280 }}
            className="fixed right-0 top-0 z-50 flex h-full w-full max-w-xl flex-col overflow-y-auto border-l border-border bg-background shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-border px-6 py-4">
              <div className="flex items-center gap-2">
                {brand && (
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: brand.accent_color }}
                  />
                )}
                <p className="font-display text-xs italic uppercase tracking-[0.22em] text-muted-foreground">
                  {brand?.name ?? '—'} · scheduled
                </p>
              </div>
              <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close">
                <X className="h-4 w-4" />
              </Button>
            </div>

            <div className="flex flex-col gap-6 px-6 py-6">
              {post.reference_image_url && (
                <div className="relative aspect-square w-full overflow-hidden rounded-lg border border-border bg-muted">
                  <Image
                    src={post.reference_image_url}
                    alt=""
                    fill
                    sizes="(max-width: 768px) 100vw, 600px"
                    className="object-cover"
                    unoptimized
                  />
                </div>
              )}

              <div className="flex flex-col gap-3">
                <p className="whitespace-pre-line text-sm leading-relaxed">
                  {post.card_data?.caption}
                </p>
                {post.card_data?.hashtags && (
                  <div className="flex flex-wrap gap-x-2 gap-y-1 text-[13px] text-sky-400/80">
                    {post.card_data.hashtags.map((h) => (
                      <span key={h}>#{h}</span>
                    ))}
                  </div>
                )}
              </div>

              {post.card_data?.creative_direction && (
                <details className="rounded-md border border-border bg-surface p-4 text-xs">
                  <summary className="cursor-pointer font-medium tracking-tight text-muted-foreground">
                    Creative brief for the designer
                  </summary>
                  <p className="mt-2 whitespace-pre-line leading-relaxed text-muted-foreground">
                    {post.card_data.creative_direction}
                  </p>
                </details>
              )}

              <div className="flex flex-col gap-2 rounded-md border border-border bg-surface p-4">
                <Label>Scheduled for</Label>
                {editingDate ? (
                  <div className="flex gap-2">
                    <Input
                      type="date"
                      value={draftDate}
                      onChange={(e) => setDraftDate(e.target.value)}
                      disabled={busy}
                    />
                    <Button onClick={reschedule} disabled={busy}>
                      {busy ? 'Saving…' : 'Save'}
                    </Button>
                    <Button
                      variant="ghost"
                      onClick={() => {
                        setEditingDate(false);
                        setDraftDate(post.scheduled_for);
                      }}
                      disabled={busy}
                    >
                      Cancel
                    </Button>
                  </div>
                ) : (
                  <div className="flex items-center justify-between">
                    <span className="font-display italic">
                      {new Date(`${post.scheduled_for}T00:00:00`).toLocaleDateString('en-US', {
                        weekday: 'long',
                        month: 'long',
                        day: 'numeric',
                        year: 'numeric',
                      })}
                    </span>
                    <Button variant="outline" size="sm" onClick={() => setEditingDate(true)}>
                      Reschedule
                    </Button>
                  </div>
                )}
              </div>

              {error && <div className="text-sm text-red-300">{error}</div>}

              <div className="flex items-center justify-between border-t border-border pt-4">
                {post.session_id ? (
                  <Link
                    href={`/sessions/${post.session_id}`}
                    className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
                  >
                    Originating session <ExternalLink className="h-3 w-3" />
                  </Link>
                ) : (
                  <span />
                )}
                <Button variant="destructive" size="sm" onClick={unschedule} disabled={busy}>
                  <Trash2 className="h-4 w-4" /> Unschedule
                </Button>
              </div>
            </div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
