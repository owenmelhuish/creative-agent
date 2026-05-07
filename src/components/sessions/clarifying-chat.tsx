'use client';

import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import type { Brand, Session } from '@/lib/supabase/types';

type Props = {
  session: Session;
  brand: Brand;
  onSubmitted: (next: Session) => void;
};

/**
 * Stage 3 — bounded clarifying chat. The agent's questions are stored
 * server-side at session-create time; here we surface them with a staged
 * fade-in (the "stream") and collect answers in a single submit.
 */
export function ClarifyingChat({ session, brand, onSubmitted }: Props) {
  const questions = (session.clarifying_chat ?? []).filter((m) => m.role === 'agent');
  const [revealed, setRevealed] = useState(0);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (revealed >= questions.length) return;
    const t = setTimeout(() => setRevealed((r) => r + 1), 350);
    return () => clearTimeout(t);
  }, [revealed, questions.length]);

  const allReady =
    revealed >= questions.length &&
    questions.every((_, i) => (answers[i] ?? '').trim().length > 0);

  async function submit() {
    setSubmitting(true);
    setError(null);
    try {
      const orderedAnswers = questions.map((_, i) => (answers[i] ?? '').trim());
      const res = await fetch(`/api/sessions/${session.id}/clarify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ answers: orderedAnswers }),
      });
      const data: { session?: Session; error?: string } = await res.json();
      if (!res.ok || !data.session) throw new Error(data.error ?? `HTTP ${res.status}`);
      onSubmitted(data.session);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-8">
      <header className="flex flex-col gap-2">
        <p className="font-display text-xs italic uppercase tracking-[0.22em] text-muted-foreground">
          Stage 3 — Clarifying · {brand.name}
        </p>
        <h1 className="font-display text-3xl italic tracking-tight">
          {questions.length === 1
            ? 'Quick question first.'
            : `${questions.length} quick questions first.`}
        </h1>
      </header>

      <div className="flex flex-col gap-5">
        <AnimatePresence initial={false}>
          {questions.slice(0, revealed).map((q, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35 }}
              className="flex flex-col gap-2"
            >
              <div className="flex items-start gap-3">
                <span
                  className="mt-1.5 h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: brand.accent_color }}
                />
                <p className="text-sm leading-relaxed">{q.content}</p>
              </div>
              <Textarea
                value={answers[i] ?? ''}
                onChange={(e) =>
                  setAnswers((prev) => ({ ...prev, [i]: e.target.value }))
                }
                placeholder="Your answer…"
                rows={3}
                disabled={submitting}
                className="ml-5"
              />
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {error && <div className="text-sm text-red-300">{error}</div>}

      <div className="flex justify-end">
        <Button onClick={submit} disabled={!allReady || submitting}>
          {submitting ? 'Sending…' : 'Continue'}
          <ArrowRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
