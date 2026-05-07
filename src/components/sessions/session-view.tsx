'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ClarifyingChat } from './clarifying-chat';
import { GenerationLoading } from './generation-loading';
import { IgMockupCard } from './ig-mockup-card';
import type { Brand, GeneratedCard, Session } from '@/lib/supabase/types';

type Props = {
  initialSession: Session;
  brand: Brand;
  canonicalCount: number;
};

export function SessionView({ initialSession, brand, canonicalCount }: Props) {
  const router = useRouter();
  const [session, setSession] = useState<Session>(initialSession);
  const [error, setError] = useState<string | null>(null);
  const [scheduledFor, setScheduledFor] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const generationStarted = useRef(false);

  const triggerGeneration = useCallback(async () => {
    if (generationStarted.current) return;
    generationStarted.current = true;
    try {
      const res = await fetch(`/api/sessions/${initialSession.id}/generate`, {
        method: 'POST',
      });
      const data: { session?: Session; error?: string } = await res.json();
      if (!res.ok || !data.session) {
        throw new Error(data.error ?? `HTTP ${res.status}`);
      }
      setSession(data.session);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, [initialSession.id]);

  useEffect(() => {
    if (session.stage === 'generating' && (session.generated_cards?.length ?? 0) === 0) {
      void triggerGeneration();
    }
  }, [session.stage, session.generated_cards, triggerGeneration]);

  async function postDecision(
    decision: 'card_a' | 'card_b' | 'both_rejected',
  ): Promise<Session | null> {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/sessions/${session.id}/decision`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision }),
      });
      const data: { session?: Session; error?: string } = await res.json();
      if (!res.ok || !data.session) throw new Error(data.error ?? `HTTP ${res.status}`);
      setSession(data.session);
      return data.session;
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function schedule(date: string) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/sessions/${session.id}/schedule`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ date }),
      });
      const data: { error?: string } = await res.json();
      if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
      setScheduledFor(date);
      setSession((prev) => ({ ...prev, stage: 'scheduled' }));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  // ---------- Stage routing ----------

  if (session.stage === 'clarifying') {
    return (
      <ClarifyingChat
        session={session}
        brand={brand}
        onSubmitted={(next) => setSession(next)}
      />
    );
  }

  if (session.stage === 'generating') {
    return (
      <div className="flex flex-col gap-4">
        <GenerationLoading brand={brand} canonicalCount={canonicalCount} />
        {error && (
          <div className="flex items-center gap-3 text-sm text-red-300">
            <span>{error}</span>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                generationStarted.current = false;
                void triggerGeneration();
              }}
            >
              Retry
            </Button>
          </div>
        )}
      </div>
    );
  }

  const cards = session.generated_cards ?? [];
  const cardA = cards.find((c) => c.position === 'a') ?? cards[0];
  const cardB = cards.find((c) => c.position === 'b') ?? cards[1];

  if (session.stage === 'scheduled') {
    return (
      <ScheduledConfirmation
        date={scheduledFor ?? null}
        onNew={() => router.push('/sessions/new')}
        onCalendar={() => router.push('/calendar')}
      />
    );
  }

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-2">
        <p className="font-display text-xs italic uppercase tracking-[0.22em] text-muted-foreground">
          {session.stage === 'decided'
            ? 'Stage 6 — Schedule'
            : 'Stage 5 — Pick the one that lands'}{' '}
          · {brand.name}
        </p>
        <h1 className="font-display text-3xl italic tracking-tight">
          {session.stage === 'decided'
            ? 'When should this go live?'
            : 'Two distinct options.'}
        </h1>
      </header>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        {[cardA, cardB].map((card, i) => {
          if (!card) return null;
          const position = card.position;
          const accepted = session.decision === `card_${position}`;
          const rejected =
            (session.decision && session.decision !== `card_${position}`) ||
            (session.rejection_reasons?.[position] ?? null) !== null;
          const state: 'pending' | 'accepted' | 'rejected' = accepted
            ? 'accepted'
            : rejected
              ? 'rejected'
              : 'pending';
          return (
            <IgMockupCard
              key={position}
              card={card}
              brand={brand}
              uploadedCreativeUrl={session.reference_image_url}
              delayIndex={i}
              state={state}
              disabled={busy || session.stage !== 'reviewing'}
              onAccept={() => postDecision(position === 'a' ? 'card_a' : 'card_b')}
              onReject={async () => {
                // If the other card is also rejected (or no decision yet and only this one rejected),
                // we leave it as a per-card reject by simulating both_rejected only when both go.
                const otherPosition = position === 'a' ? 'b' : 'a';
                const otherCard = cards.find((c) => c.position === otherPosition);
                const otherAlreadyDecided =
                  session.decision === `card_${otherPosition}` ||
                  (session.rejection_reasons?.[otherPosition] ?? null) !== null;
                if (!otherCard) return;
                if (otherAlreadyDecided && session.decision !== `card_${otherPosition}`) {
                  await postDecision('both_rejected');
                } else {
                  // Soft reject — track in rejection_reasons but don't finalise the session.
                  setSession((prev) => ({
                    ...prev,
                    rejection_reasons: {
                      ...(prev.rejection_reasons ?? {}),
                      [position]: 'unspecified',
                    },
                  }));
                }
              }}
            />
          );
        })}
      </div>

      {session.stage === 'decided' && (
        <SchedulePanel busy={busy} onSchedule={schedule} />
      )}

      {session.stage === 'reviewing' &&
        session.rejection_reasons?.a &&
        session.rejection_reasons?.b && (
          <BothRejectedNotice
            onStartOver={() => {
              void postDecision('both_rejected').then(() =>
                router.push('/sessions/new'),
              );
            }}
          />
        )}

      {error && <div className="text-sm text-red-300">{error}</div>}
    </div>
  );
}

function SchedulePanel({
  busy,
  onSchedule,
}: {
  busy: boolean;
  onSchedule: (date: string) => void;
}) {
  const today = new Date().toISOString().slice(0, 10);
  const [date, setDate] = useState(today);

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="flex flex-wrap items-end gap-4 rounded-xl border border-border bg-surface px-5 py-4"
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="sch-date">Schedule for</Label>
        <Input
          id="sch-date"
          type="date"
          value={date}
          min={today}
          onChange={(e) => setDate(e.target.value)}
          disabled={busy}
        />
      </div>
      <Button onClick={() => onSchedule(date)} disabled={busy}>
        {busy ? 'Scheduling…' : 'Schedule'}
      </Button>
    </motion.div>
  );
}

function ScheduledConfirmation({
  date,
  onNew,
  onCalendar,
}: {
  date: string | null;
  onNew: () => void;
  onCalendar: () => void;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className="flex flex-col items-start gap-4"
    >
      <p className="font-display text-xs italic uppercase tracking-[0.22em] text-muted-foreground">
        Stage 6 — Scheduled
      </p>
      <h1 className="font-display text-4xl italic tracking-tight">
        Scheduled{date ? ` for ${date}` : ''}.
      </h1>
      <p className="max-w-prose text-sm text-muted-foreground">
        The accepted card landed on the calendar. The rejected card is logged as
        training signal for the next generation.
      </p>
      <div className="flex gap-3">
        <Button onClick={onCalendar} variant="outline">
          View calendar
        </Button>
        <Button onClick={onNew}>Start new session</Button>
      </div>
    </motion.div>
  );
}

function BothRejectedNotice({ onStartOver }: { onStartOver: () => void }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-surface px-5 py-4">
      <p className="text-sm text-muted-foreground">
        Both rejected. The both-rejected feedback-and-regenerate flow lands in Week 6;
        for now, start a new session.
      </p>
      <Button onClick={onStartOver}>Start over</Button>
    </div>
  );
}

// Suppress unused-import warning for cards type when callers consume only Brand.
export type _CardsRef = GeneratedCard[];
