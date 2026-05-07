'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { ClarifyingChat } from './clarifying-chat';
import { GenerationLoading } from './generation-loading';
import { IgMockupCard } from './ig-mockup-card';
import type { Brand, Session, SessionDecision } from '@/lib/supabase/types';

type Props = {
  initialSession: Session;
  brand: Brand;
  canonicalCount: number;
};

type CardLocal = {
  decision: 'pending' | 'accepted' | 'rejected';
  reason: string | null;
};

const stageTransition = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -8 },
  transition: { duration: 0.3, ease: [0.2, 0.8, 0.2, 1] },
};

export function SessionView({ initialSession, brand, canonicalCount }: Props) {
  const router = useRouter();
  const [session, setSession] = useState<Session>(initialSession);
  const [error, setError] = useState<string | null>(null);
  const [scheduledFor, setScheduledFor] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [cardA, setCardA] = useState<CardLocal>({ decision: 'pending', reason: null });
  const [cardB, setCardB] = useState<CardLocal>({ decision: 'pending', reason: null });
  const generationStarted = useRef(false);
  const decisionPosted = useRef(false);

  const triggerGeneration = useCallback(async () => {
    if (generationStarted.current) return;
    generationStarted.current = true;
    try {
      const res = await fetch(`/api/sessions/${initialSession.id}/generate`, {
        method: 'POST',
      });
      const data: { session?: Session; error?: string } = await res.json();
      if (!res.ok || !data.session) throw new Error(data.error ?? `HTTP ${res.status}`);
      setSession(data.session);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, [initialSession.id]);

  // Reset per-card state when a new card pair arrives (e.g. after regeneration).
  useEffect(() => {
    setCardA({ decision: 'pending', reason: null });
    setCardB({ decision: 'pending', reason: null });
    decisionPosted.current = false;
  }, [session.generated_cards]);

  useEffect(() => {
    if (session.stage === 'generating' && (session.generated_cards?.length ?? 0) === 0) {
      void triggerGeneration();
    }
  }, [session.stage, session.generated_cards, triggerGeneration]);

  const finalDecision = computeFinal(cardA, cardB);

  const postDecision = useCallback(async () => {
    if (!finalDecision || decisionPosted.current) return;
    decisionPosted.current = true;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/sessions/${session.id}/decision`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          decision: finalDecision,
          rejectionReasonA: cardA.decision === 'rejected' ? cardA.reason : null,
          rejectionReasonB: cardB.decision === 'rejected' ? cardB.reason : null,
        }),
      });
      const data: { session?: Session; error?: string } = await res.json();
      if (!res.ok || !data.session) throw new Error(data.error ?? `HTTP ${res.status}`);
      setSession(data.session);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      decisionPosted.current = false;
    } finally {
      setBusy(false);
    }
  }, [finalDecision, cardA, cardB, session.id]);

  useEffect(() => {
    if (finalDecision && !decisionPosted.current) {
      void postDecision();
    }
  }, [finalDecision, postDecision]);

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

  async function regenerate(feedback: string) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/sessions/${session.id}/regenerate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ feedback }),
      });
      const data: { session?: Session; error?: string } = await res.json();
      if (!res.ok || !data.session) throw new Error(data.error ?? `HTTP ${res.status}`);
      setSession(data.session);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  // ---------- Stage routing ----------

  return (
    <AnimatePresence mode="wait">
      {session.stage === 'clarifying' ? (
        <motion.div key="clarifying" {...stageTransition}>
          <ClarifyingChat
            session={session}
            brand={brand}
            onSubmitted={(next) => setSession(next)}
          />
        </motion.div>
      ) : session.stage === 'generating' ? (
        <motion.div key="generating" {...stageTransition} className="flex flex-col gap-4">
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
        </motion.div>
      ) : session.stage === 'scheduled' ? (
        <motion.div key="scheduled" {...stageTransition}>
          <ScheduledConfirmation
            date={scheduledFor ?? null}
            onNew={() => router.push('/sessions/new')}
            onCalendar={() => router.push('/calendar')}
          />
        </motion.div>
      ) : (
        <motion.div key="reviewing" {...stageTransition} className="flex flex-col gap-8">
          <CardPair
            session={session}
            brand={brand}
            cardA={cardA}
            cardB={cardB}
            busy={busy}
            onAccept={(pos) => {
              if (pos === 'a') setCardA({ decision: 'accepted', reason: null });
              else setCardB({ decision: 'accepted', reason: null });
            }}
            onReject={(pos, reason) => {
              if (pos === 'a') setCardA({ decision: 'rejected', reason });
              else setCardB({ decision: 'rejected', reason });
            }}
          />

          {finalDecision && finalDecision !== 'both_rejected' && session.stage === 'decided' && (
            <SchedulePanel busy={busy} onSchedule={schedule} />
          )}

          {finalDecision === 'both_rejected' && (
            <BothRejectedFeedback
              busy={busy}
              brand={brand}
              onRegenerate={regenerate}
              onStartOver={() => router.push('/sessions/new')}
            />
          )}

          {error && <div className="text-sm text-red-300">{error}</div>}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function computeFinal(a: CardLocal, b: CardLocal): SessionDecision | null {
  if (a.decision === 'accepted') return 'card_a';
  if (b.decision === 'accepted') return 'card_b';
  if (a.decision === 'rejected' && b.decision === 'rejected') return 'both_rejected';
  return null;
}

function CardPair({
  session,
  brand,
  cardA,
  cardB,
  busy,
  onAccept,
  onReject,
}: {
  session: Session;
  brand: Brand;
  cardA: CardLocal;
  cardB: CardLocal;
  busy: boolean;
  onAccept: (pos: 'a' | 'b') => void;
  onReject: (pos: 'a' | 'b', reason: string) => void;
}) {
  const cards = session.generated_cards ?? [];
  const a = cards.find((c) => c.position === 'a') ?? cards[0];
  const b = cards.find((c) => c.position === 'b') ?? cards[1];
  const headline =
    cardA.decision === 'accepted' || cardB.decision === 'accepted'
      ? 'When should this go live?'
      : cardA.decision === 'rejected' && cardB.decision === 'rejected'
        ? "Neither landed. Tell me what's missing."
        : 'Two distinct options.';

  return (
    <>
      <header className="flex flex-col gap-2">
        <p className="font-display text-xs italic uppercase tracking-[0.22em] text-muted-foreground">
          Stage 5 — Review · {brand.name}
        </p>
        <h1 className="font-display text-3xl italic tracking-tight">{headline}</h1>
      </header>
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        {[
          { card: a, local: cardA, pos: 'a' as const },
          { card: b, local: cardB, pos: 'b' as const },
        ].map(({ card, local, pos }, i) =>
          card ? (
            <IgMockupCard
              key={pos}
              card={card}
              brand={brand}
              uploadedCreativeUrl={session.reference_image_url}
              delayIndex={i}
              state={local.decision}
              rejectionReason={local.reason}
              disabled={busy}
              onAccept={() => onAccept(pos)}
              onReject={(reason) => onReject(pos, reason)}
            />
          ) : null,
        )}
      </div>
    </>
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

function BothRejectedFeedback({
  busy,
  brand,
  onRegenerate,
  onStartOver,
}: {
  busy: boolean;
  brand: Brand;
  onRegenerate: (feedback: string) => void;
  onStartOver: () => void;
}) {
  const [feedback, setFeedback] = useState('');
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="mx-auto w-full max-w-2xl"
    >
      <div className="flex flex-col gap-4 rounded-xl border border-border bg-surface px-6 py-5">
        <div className="flex items-start gap-3">
          <span
            className="mt-1.5 h-2 w-2 rounded-full"
            style={{ backgroundColor: brand.accent_color }}
          />
          <div className="flex-1">
            <p className="font-display text-sm italic text-foreground">
              Try again with feedback?
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              One paragraph on what didn't land — angle, tone, what the brand actually wants.
              I'll regenerate with that in mind.
            </p>
          </div>
        </div>
        <Textarea
          value={feedback}
          onChange={(e) => setFeedback(e.target.value)}
          rows={4}
          placeholder='e.g. "Too playful — the brand wants more authority and clinical credibility here."'
          disabled={busy}
        />
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onStartOver} disabled={busy}>
            Start over instead
          </Button>
          <Button
            onClick={() => onRegenerate(feedback.trim())}
            disabled={busy || feedback.trim().length === 0}
          >
            {busy ? 'Regenerating…' : 'Regenerate'}
          </Button>
        </div>
      </div>
    </motion.div>
  );
}
