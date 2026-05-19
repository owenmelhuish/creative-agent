'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import { CalendarDays, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CalendarPicker } from '@/components/ui/calendar-picker';
import { Dialog } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { ClarifyingChat } from './clarifying-chat';
import { GenerationLoading } from './generation-loading';
import { IgMockupCard } from './ig-mockup-card';
import type { Brand, Session } from '@/lib/supabase/types';

export type QueueMode = {
  /** The tab's anchor date. Used as the DEFAULT in the schedule modal; the
   * operator can override (e.g. after seeing the card they realize it
   * fits a different day better). */
  currentDate: string;
  /** Fired after a card is successfully scheduled. Wizard updates the
   * tab's status badge but does not auto-advance — the operator stays on
   * this tab to keep working (e.g. accept card B too, regenerate, etc.). */
  onScheduled: (chosenDate: string) => void;
  /** Optional — operator opts out of this tab entirely. */
  onSkip?: () => void;
};

type Props = {
  initialSession: Session;
  brand: Brand;
  canonicalCount: number;
  /** Optional queue mode for the multi-date wizard. When set, Accept skips
   * the calendar modal and schedules directly to currentDate; the review
   * header is suppressed (the wizard owns it). */
  queueMode?: QueueMode;
};

/**
 * Per-card local state. Each of the two cards has independent lifecycle:
 *   pending   → not yet decided; ✓ Accept or ✗ Reject available
 *   scheduled → operator accepted + picked a date; card is locked, shows
 *               its scheduled date; the OTHER card remains interactive
 *   rejected  → operator rejected (no regen); card is locked + dimmed
 */
type CardLocal =
  | { decision: 'pending' }
  | { decision: 'scheduled'; date: string }
  | { decision: 'rejected'; reason: string };

const stageTransition = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -8 },
  transition: { duration: 0.3, ease: [0.2, 0.8, 0.2, 1] },
};

export function SessionView({ initialSession, brand, canonicalCount, queueMode }: Props) {
  const router = useRouter();
  const [session, setSession] = useState<Session>(initialSession);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [regeneratingPos, setRegeneratingPos] = useState<'a' | 'b' | null>(null);
  const [cardA, setCardA] = useState<CardLocal>({ decision: 'pending' });
  const [cardB, setCardB] = useState<CardLocal>({ decision: 'pending' });
  const [scheduleDialogPos, setScheduleDialogPos] = useState<'a' | 'b' | null>(null);
  const [scheduledCount, setScheduledCount] = useState(0);
  const generationStarted = useRef(false);
  const lastCardPairKey = useRef<string>('');

  const triggerGeneration = useCallback(async () => {
    if (generationStarted.current) return;
    generationStarted.current = true;
    try {
      const res = await fetch(`/api/sessions/${session.id}/generate`, { method: 'POST' });
      const data: { session?: Session; error?: string } = await res.json();
      if (!res.ok || !data.session) throw new Error(data.error ?? `HTTP ${res.status}`);
      setSession(data.session);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, [session.id]);

  // Reset per-card local state only when the actual card content changes
  // (new generation, full regeneration, per-card regeneration). Supabase
  // returns a fresh array reference on every response, so we compare by
  // caption fingerprint, not by reference.
  useEffect(() => {
    const cards = session.generated_cards ?? [];
    const key = cards.map((c) => `${c.position}:${c.caption}`).join('||');
    if (key && key !== lastCardPairKey.current) {
      lastCardPairKey.current = key;
      setCardA({ decision: 'pending' });
      setCardB({ decision: 'pending' });
      setRegeneratingPos(null);
    } else if (!key) {
      lastCardPairKey.current = '';
    }
  }, [session.generated_cards]);

  useEffect(() => {
    if (session.stage === 'generating' && (session.generated_cards?.length ?? 0) === 0) {
      generationStarted.current = false;
      void triggerGeneration();
    }
  }, [session.stage, session.generated_cards, triggerGeneration]);

  async function scheduleCard(position: 'a' | 'b', date: string) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/sessions/${session.id}/schedule`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ position, date }),
      });
      const data: { session?: Session; error?: string } = await res.json();
      if (!res.ok || !data.session) throw new Error(data.error ?? `HTTP ${res.status}`);
      setSession(data.session);
      if (position === 'a') setCardA({ decision: 'scheduled', date });
      else setCardB({ decision: 'scheduled', date });
      setScheduledCount((c) => c + 1);
      setScheduleDialogPos(null);
      if (queueMode) {
        // Fire the wizard observer with the date that was actually picked
        // (may differ from queueMode.currentDate if operator changed it in
        // the modal). No auto-advance — operator stays on this tab.
        queueMode.onScheduled(date);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function rejectCard(position: 'a' | 'b', reason: string) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/sessions/${session.id}/reject-card`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ position, reason }),
      });
      if (!res.ok) {
        const data: { error?: string } = await res.json().catch(() => ({}));
        throw new Error(data.error ?? `HTTP ${res.status}`);
      }
      if (position === 'a') setCardA({ decision: 'rejected', reason });
      else setCardB({ decision: 'rejected', reason });
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function regenerateCard(position: 'a' | 'b', feedback: string) {
    setRegeneratingPos(position);
    setError(null);
    try {
      const res = await fetch(`/api/sessions/${session.id}/regenerate-card`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ position, feedback }),
      });
      const data: { session?: Session; error?: string } = await res.json();
      if (!res.ok || !data.session) throw new Error(data.error ?? `HTTP ${res.status}`);
      setSession(data.session);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setRegeneratingPos(null);
    }
  }

  async function regeneratePair(feedback: string) {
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

  async function generateAnother() {
    setError(null);
    setScheduledCount(0);
    try {
      const res = await fetch(`/api/sessions/${session.id}/refresh`, { method: 'POST' });
      const data: { session?: Session; error?: string } = await res.json();
      if (!res.ok || !data.session) throw new Error(data.error ?? `HTTP ${res.status}`);
      setSession(data.session);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  function endSession() {
    if (scheduledCount > 0) router.push('/calendar');
    else router.push('/sessions/new');
  }

  const bothRejected =
    cardA.decision === 'rejected' && cardB.decision === 'rejected';
  const bothDecided =
    cardA.decision !== 'pending' && cardB.decision !== 'pending';

  const showReviewHeader =
    session.stage === 'generating' ||
    session.stage === 'reviewing' ||
    session.stage === 'decided' ||
    session.stage === 'scheduled';

  return (
    <div className="flex flex-col gap-6">
      {showReviewHeader && !queueMode && (
        <ReviewHeader
          brand={brand}
          scheduledCount={scheduledCount}
          onEnd={endSession}
          onAnother={scheduledCount > 0 || bothDecided ? generateAnother : null}
        />
      )}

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
        ) : (
          <motion.div key="reviewing" {...stageTransition} className="flex flex-col gap-8">
            <CardPair
              session={session}
              brand={brand}
              cardA={cardA}
              cardB={cardB}
              busy={busy}
              regeneratingPos={regeneratingPos}
              onAcceptOpen={(pos) => setScheduleDialogPos(pos)}
              onReject={rejectCard}
              onRegenerateCard={regenerateCard}
            />

            {bothRejected && (
              <BothRejectedFeedback
                busy={busy}
                brand={brand}
                onRegenerate={regeneratePair}
                onStartOver={() => router.push('/sessions/new')}
              />
            )}

            {bothDecided && !bothRejected && !queueMode && (
              <BothDecidedFooter
                scheduledCount={scheduledCount}
                onAnother={generateAnother}
                onEnd={endSession}
              />
            )}

            {error && <div className="text-sm text-red-300">{error}</div>}
          </motion.div>
        )}
      </AnimatePresence>

      <ScheduleDialog
        open={scheduleDialogPos !== null}
        position={scheduleDialogPos}
        brand={brand}
        busy={busy}
        defaultDate={queueMode?.currentDate ?? null}
        onClose={() => !busy && setScheduleDialogPos(null)}
        onConfirm={(date) => {
          if (scheduleDialogPos) void scheduleCard(scheduleDialogPos, date);
        }}
      />
    </div>
  );
}

function ReviewHeader({
  brand,
  scheduledCount,
  onEnd,
  onAnother,
}: {
  brand: Brand;
  scheduledCount: number;
  onEnd: () => void;
  onAnother: (() => void) | null;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface px-4 py-2 text-xs">
      <div className="flex items-center gap-3 text-muted-foreground">
        <span className="font-display italic uppercase tracking-[0.18em]">
          {brand.name}
        </span>
        <span>·</span>
        <span>
          <span className="text-foreground">{scheduledCount}</span> scheduled this session
        </span>
      </div>
      <div className="flex items-center gap-3">
        {onAnother && (
          <button
            onClick={onAnother}
            className="text-foreground/80 hover:text-foreground"
          >
            Generate another idea
          </button>
        )}
        <button onClick={onEnd} className="text-foreground/70 hover:text-foreground">
          End session
        </button>
      </div>
    </div>
  );
}

function CardPair({
  session,
  brand,
  cardA,
  cardB,
  busy,
  regeneratingPos,
  onAcceptOpen,
  onReject,
  onRegenerateCard,
}: {
  session: Session;
  brand: Brand;
  cardA: CardLocal;
  cardB: CardLocal;
  busy: boolean;
  regeneratingPos: 'a' | 'b' | null;
  onAcceptOpen: (pos: 'a' | 'b') => void;
  onReject: (pos: 'a' | 'b', reason: string) => void;
  onRegenerateCard: (pos: 'a' | 'b', feedback: string) => void;
}) {
  const cards = session.generated_cards ?? [];
  const a = cards.find((c) => c.position === 'a') ?? cards[0];
  const b = cards.find((c) => c.position === 'b') ?? cards[1];

  const headline = decisionHeadline(cardA, cardB);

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
              key={`${session.id}-${pos}-${card.caption.slice(0, 16)}`}
              card={card}
              brand={brand}
              uploadedCreativeUrl={session.reference_image_url}
              delayIndex={i}
              state={local.decision}
              scheduledFor={local.decision === 'scheduled' ? local.date : null}
              rejectionReason={local.decision === 'rejected' ? local.reason : null}
              disabled={busy || regeneratingPos !== null || local.decision !== 'pending'}
              regenerating={regeneratingPos === pos}
              onAccept={() => onAcceptOpen(pos)}
              onReject={(reason) => onReject(pos, reason)}
              onRegenerate={(feedback) => onRegenerateCard(pos, feedback)}
            />
          ) : null,
        )}
      </div>
    </>
  );
}

function decisionHeadline(a: CardLocal, b: CardLocal): string {
  const scheduledCount =
    (a.decision === 'scheduled' ? 1 : 0) + (b.decision === 'scheduled' ? 1 : 0);
  const rejectedCount =
    (a.decision === 'rejected' ? 1 : 0) + (b.decision === 'rejected' ? 1 : 0);
  if (a.decision === 'rejected' && b.decision === 'rejected') {
    return "Neither landed. Tell me what's missing.";
  }
  if (scheduledCount === 2) return 'Both scheduled. Nice run.';
  if (scheduledCount === 1 && rejectedCount === 1) return 'One scheduled, one passed.';
  if (scheduledCount === 1) return 'One scheduled. What about the other?';
  if (rejectedCount === 1) return 'One down. The other?';
  return 'Two distinct options.';
}

function ScheduleDialog({
  open,
  position,
  brand,
  busy,
  defaultDate,
  onClose,
  onConfirm,
}: {
  open: boolean;
  position: 'a' | 'b' | null;
  brand: Brand;
  busy: boolean;
  defaultDate?: string | null;
  onClose: () => void;
  onConfirm: (date: string) => void;
}) {
  const today = new Date().toISOString().slice(0, 10);
  const initial = defaultDate && defaultDate >= today ? defaultDate : today;
  const [date, setDate] = useState(initial);

  // Reset to the suggested date every time the dialog opens (queue mode
  // passes the tab's anchor date; operator can still change it).
  useEffect(() => {
    if (open) setDate(initial);
  }, [open, initial]);

  const pretty = date ? formatPrettyDate(date) : null;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={position ? `Schedule option ${position.toUpperCase()}` : 'Schedule'}
      description={`Pick a date for the ${brand.name} feed. You can keep working on the other option after.`}
      size="md"
    >
      <div className="flex flex-col gap-5">
        <CalendarPicker
          value={date}
          minDate={today}
          accentColor={brand.accent_color}
          onSelect={setDate}
        />
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
          <div className="text-xs text-muted-foreground">
            {pretty ? (
              <>
                Selected: <span className="text-foreground">{pretty}</span>
              </>
            ) : (
              'Pick a date'
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button variant="ghost" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button onClick={() => onConfirm(date)} disabled={busy || !date} size="lg">
              <CalendarDays className="h-4 w-4" />
              {busy ? 'Scheduling…' : 'Schedule this post'}
            </Button>
          </div>
        </div>
      </div>
    </Dialog>
  );
}

function formatPrettyDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

function BothDecidedFooter({
  scheduledCount,
  onAnother,
  onEnd,
}: {
  scheduledCount: number;
  onAnother: () => void;
  onEnd: () => void;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-surface px-6 py-4"
    >
      <div>
        <p className="font-display text-base italic">
          {scheduledCount > 0
            ? `${scheduledCount} post${scheduledCount === 1 ? '' : 's'} scheduled this session.`
            : 'Both options passed.'}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          Keep going for another pair, or call it.
        </p>
      </div>
      <div className="flex gap-2">
        <Button variant="outline" onClick={onEnd}>
          End session
        </Button>
        <Button onClick={onAnother}>
          <Plus className="h-4 w-4" /> Generate another idea
        </Button>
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
              I'll regenerate both with that in mind.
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
            {busy ? 'Regenerating…' : 'Regenerate both'}
          </Button>
        </div>
      </div>
    </motion.div>
  );
}
