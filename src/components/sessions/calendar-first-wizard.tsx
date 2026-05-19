'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { ArrowRight, Check, Send, Sparkles, X } from 'lucide-react';
import { useBrand } from '@/components/app-shell/brand-context';
import { Button } from '@/components/ui/button';
import { CalendarPicker } from '@/components/ui/calendar-picker';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import {
  IdeationIntake,
  type IdeationIntakeInitialValues,
} from './ideation-intake';
import { SessionView } from './session-view';
import type {
  ApprovedPost,
  Brand,
  ReferencePost,
  Session,
} from '@/lib/supabase/types';

type WizardStep = 'date' | 'workflow';
type TabSubStep = 'briefing' | 'form' | 'session';
type ChatMsg = NonNullable<Session['clarifying_chat']>[number];

type Draft = {
  campaign_theme: string;
  specific_moment: string;
  tone_notes: string;
  additional_context: string;
};

type Tab = {
  date: string;
  subStep: TabSubStep;
  chat: ChatMsg[];
  latestDraft: Draft | null;
  drafting: boolean;
  briefingError: string | null;
  operatorInput: string;
  session: Session | null;
  /** Count of approved_posts produced from this tab. */
  scheduledCount: number;
};

/**
 * Calendar-first Ideation wizard, tabbed-parallel.
 *
 *   Step 1 — Multi-select target dates on a large calendar.
 *   Step 2 — All briefs auto-generate in parallel; tabs at the top let
 *            the operator bounce between dates. Each tab is its own
 *            independent slot: briefing chat → form → A/B + schedule.
 *            Tabs stay mounted, so state persists when switching back.
 *
 * Mental model: like browser tabs — each is an independent working
 * surface anchored to a target date. Scheduling pops the standard modal
 * (defaults to the tab's date but operator can change). Multiple cards
 * can be scheduled from one tab to different dates.
 */
export function CalendarFirstWizard() {
  const router = useRouter();
  const { currentBrand } = useBrand();

  const [step, setStep] = useState<WizardStep>('date');
  const [pickedDates, setPickedDates] = useState<string[]>([]);
  const [briefingMode, setBriefingMode] = useState<'auto' | 'manual'>('auto');
  const [scheduledDates, setScheduledDates] = useState<string[]>([]);
  const [canonicalCount, setCanonicalCount] = useState(0);

  const [tabs, setTabs] = useState<Tab[]>([]);
  const [activeIdx, setActiveIdx] = useState(0);

  // Fetch scheduled posts (for calendar dots) + canonical count (for SessionView).
  useEffect(() => {
    if (!currentBrand) return;
    let aborted = false;
    const now = new Date();
    const months: string[] = [];
    for (let i = 0; i < 4; i++) {
      const m = new Date(now.getFullYear(), now.getMonth() + i, 1);
      months.push(`${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}`);
    }
    Promise.all([
      ...months.map((month) =>
        fetch(`/api/calendar/posts?month=${month}&brandId=${currentBrand.id}`).then((r) => r.json()),
      ),
      fetch(`/api/library/references?brandId=${currentBrand.id}`).then((r) => r.json()),
    ])
      .then((all) => {
        if (aborted) return;
        const postResults = all.slice(0, months.length) as Array<{ posts?: ApprovedPost[] }>;
        const refResult = all[all.length - 1] as { references?: ReferencePost[] };
        const dates = new Set<string>();
        for (const r of postResults) {
          for (const p of r.posts ?? []) {
            if (p.scheduled_for) dates.add(p.scheduled_for);
          }
        }
        setScheduledDates(Array.from(dates));
        setCanonicalCount(
          (refResult.references ?? []).filter((r) => r.is_canonical_example).length,
        );
      })
      .catch(() => {});
    return () => {
      aborted = true;
    };
  }, [currentBrand]);

  function toggleDate(iso: string) {
    setPickedDates((prev) =>
      prev.includes(iso) ? prev.filter((d) => d !== iso) : [...prev, iso].sort(),
    );
  }

  const callDraftForTab = useCallback(
    async (idx: number, date: string, chatToSend: ChatMsg[]) => {
      if (!currentBrand) return;
      setTabs((prev) =>
        prev.map((t, i) =>
          i === idx ? { ...t, drafting: true, briefingError: null } : t,
        ),
      );
      try {
        const res = await fetch('/api/sessions/draft-brief', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            brandId: currentBrand.id,
            plannedDate: date,
            chatHistory: chatToSend,
          }),
        });
        const data: { message?: string; draft?: Draft; error?: string } = await res.json();
        if (!res.ok || !data.message || !data.draft) {
          throw new Error(data.error ?? `HTTP ${res.status}`);
        }
        const newChat: ChatMsg[] = [...chatToSend, { role: 'agent', content: data.message }];
        setTabs((prev) =>
          prev.map((t, i) =>
            i === idx
              ? {
                  ...t,
                  chat: newChat,
                  latestDraft: data.draft ?? null,
                  drafting: false,
                  briefingError: null,
                }
              : t,
          ),
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setTabs((prev) =>
          prev.map((t, i) =>
            i === idx ? { ...t, drafting: false, briefingError: msg } : t,
          ),
        );
      }
    },
    [currentBrand],
  );

  function startWorkflow(mode: 'auto' | 'manual') {
    if (pickedDates.length === 0 || !currentBrand) return;
    const initialTabs: Tab[] = pickedDates.map((d) => ({
      date: d,
      subStep: mode === 'manual' ? 'form' : 'briefing',
      chat: [],
      latestDraft: null,
      drafting: mode === 'auto',
      briefingError: null,
      operatorInput: '',
      session: null,
      scheduledCount: 0,
    }));
    setTabs(initialTabs);
    setBriefingMode(mode);
    setActiveIdx(0);
    setStep('workflow');
    if (mode === 'auto') {
      // Fire all drafts in parallel.
      initialTabs.forEach((t, i) => void callDraftForTab(i, t.date, []));
    }
  }

  function updateTab(idx: number, patch: Partial<Tab>) {
    setTabs((prev) => prev.map((t, i) => (i === idx ? { ...t, ...patch } : t)));
  }

  function sendRefinement(idx: number) {
    const t = tabs[idx];
    if (!t || t.drafting || t.operatorInput.trim().length === 0) return;
    const nextChat: ChatMsg[] = [...t.chat, { role: 'operator', content: t.operatorInput.trim() }];
    updateTab(idx, { operatorInput: '' });
    void callDraftForTab(idx, t.date, nextChat);
  }

  function openForm(idx: number) {
    updateTab(idx, { subStep: 'form' });
  }

  function backToBriefing(idx: number) {
    if (briefingMode === 'manual') return; // no briefing in manual mode
    updateTab(idx, { subStep: 'briefing' });
  }

  function handleSessionCreated(idx: number, session: Session) {
    updateTab(idx, { subStep: 'session', session });
  }

  function handleScheduled(idx: number) {
    setTabs((prev) =>
      prev.map((t, i) =>
        i === idx ? { ...t, scheduledCount: t.scheduledCount + 1 } : t,
      ),
    );
  }

  function endSession() {
    const anyScheduled = tabs.some((t) => t.scheduledCount > 0);
    router.push(anyScheduled ? '/calendar' : '/sessions/new');
  }

  // ---- render ----

  if (step === 'date') {
    return (
      <DateStep
        currentBrand={currentBrand}
        scheduledDates={scheduledDates}
        pickedDates={pickedDates}
        onToggle={toggleDate}
        onContinue={() => startWorkflow('auto')}
        onSkipBriefing={() => startWorkflow('manual')}
      />
    );
  }

  const totalScheduled = tabs.reduce((sum, t) => sum + t.scheduledCount, 0);

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface px-4 py-2 text-xs">
        <div className="flex items-center gap-3 text-muted-foreground">
          <span className="font-display italic uppercase tracking-[0.18em]">
            Plan · {currentBrand?.name}
          </span>
          <span>·</span>
          <span>
            <span className="text-foreground">{totalScheduled}</span> scheduled
            this session
          </span>
        </div>
        <button
          onClick={endSession}
          className="text-muted-foreground hover:text-foreground"
        >
          End session
        </button>
      </header>

      <TabBar
        tabs={tabs}
        activeIdx={activeIdx}
        accentColor={currentBrand?.accent_color}
        onSelect={setActiveIdx}
      />

      {/* Render ALL tabs simultaneously; hide inactive ones so React state
       * (briefing chat, form edits, SessionView per-card decisions) is
       * preserved when switching tabs. */}
      <div className="flex flex-col gap-6">
        {tabs.map((tab, idx) => (
          <div
            key={tab.date}
            className={cn('flex flex-col gap-6', idx !== activeIdx && 'hidden')}
          >
            <TabPanel
              tab={tab}
              idx={idx}
              brand={currentBrand as Brand}
              canonicalCount={canonicalCount}
              briefingMode={briefingMode}
              onChangeInput={(v) => updateTab(idx, { operatorInput: v })}
              onSendRefinement={() => sendRefinement(idx)}
              onOpenForm={() => openForm(idx)}
              onBackToBriefing={() => backToBriefing(idx)}
              onSessionCreated={(s) => handleSessionCreated(idx, s)}
              onScheduled={() => handleScheduled(idx)}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

// ---- step 1: date pick ----

function DateStep({
  currentBrand,
  scheduledDates,
  pickedDates,
  onToggle,
  onContinue,
  onSkipBriefing,
}: {
  currentBrand: Brand | null;
  scheduledDates: string[];
  pickedDates: string[];
  onToggle: (d: string) => void;
  onContinue: () => void;
  onSkipBriefing: () => void;
}) {
  return (
    <section className="flex flex-col gap-8">
      <header className="flex flex-col gap-2">
        <p className="font-display text-xs italic uppercase tracking-[0.22em] text-muted-foreground">
          Stage 1 — Plan
          {currentBrand ? ` · ${currentBrand.name}` : ''}
        </p>
        <h1 className="font-display text-4xl italic tracking-tight">
          Which dates are we planning for?
        </h1>
        <p className="max-w-prose text-sm text-muted-foreground">
          Pick one or more target dates. Briefs auto-draft for each — tailored
          to the moment in time — and you can bounce between them like tabs.
        </p>
      </header>

      <div className="mx-auto w-full max-w-3xl">
        <CalendarPicker
          multiple
          size="large"
          values={pickedDates}
          minDate={new Date().toISOString().slice(0, 10)}
          accentColor={currentBrand?.accent_color}
          scheduledDates={scheduledDates}
          onToggle={onToggle}
        />
        {scheduledDates.length > 0 && (
          <p className="mt-3 text-center text-[11px] text-muted-foreground">
            Dots mark dates with posts already on the calendar.
          </p>
        )}
      </div>

      <div className="mx-auto w-full max-w-3xl">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-1 flex-col gap-2 min-w-[200px]">
            <p className="text-[10px] uppercase tracking-[0.22em] text-muted-foreground">
              Picked dates
            </p>
            {pickedDates.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                None yet. Click a date on the calendar.
              </p>
            ) : (
              <ul className="flex flex-wrap gap-1.5">
                {pickedDates.map((d) => (
                  <li key={d}>
                    <button
                      type="button"
                      onClick={() => onToggle(d)}
                      className="flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1 text-xs transition hover:border-foreground/40"
                    >
                      {formatChip(d)}
                      <X className="h-3 w-3 text-muted-foreground" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <Button
            onClick={onContinue}
            disabled={pickedDates.length === 0 || !currentBrand}
            size="lg"
          >
            <Sparkles className="h-4 w-4" />
            {pickedDates.length <= 1
              ? 'Draft the brief'
              : `Draft ${pickedDates.length} briefs`}
          </Button>
        </div>
        <div className="mt-4 flex justify-end">
          <button
            onClick={onSkipBriefing}
            disabled={pickedDates.length === 0}
            className="text-xs text-muted-foreground hover:text-foreground disabled:opacity-50"
          >
            Skip briefing — fill the form myself
          </button>
        </div>
      </div>
    </section>
  );
}

// ---- tab bar ----

function TabBar({
  tabs,
  activeIdx,
  accentColor,
  onSelect,
}: {
  tabs: Tab[];
  activeIdx: number;
  accentColor?: string;
  onSelect: (idx: number) => void;
}) {
  if (tabs.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5 border-b border-border pb-2">
      {tabs.map((tab, idx) => (
        <TabChip
          key={tab.date}
          tab={tab}
          active={idx === activeIdx}
          accentColor={accentColor}
          onClick={() => onSelect(idx)}
        />
      ))}
    </div>
  );
}

function TabChip({
  tab,
  active,
  accentColor,
  onClick,
}: {
  tab: Tab;
  active: boolean;
  accentColor?: string;
  onClick: () => void;
}) {
  const hasScheduled = tab.scheduledCount > 0;
  const label = formatChip(tab.date);
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex shrink-0 items-center gap-2 rounded-full px-3.5 py-1.5 text-xs transition',
        active
          ? 'bg-foreground text-background'
          : 'border border-border text-muted-foreground hover:border-foreground/40 hover:text-foreground',
      )}
    >
      <StatusDot
        drafting={tab.drafting}
        active={active}
        scheduled={hasScheduled}
        subStep={tab.subStep}
        accentColor={accentColor}
      />
      <span className="font-medium tracking-tight">{label}</span>
      {hasScheduled && (
        <span
          className={cn(
            'rounded-full px-1.5 py-0.5 text-[9px] font-medium',
            active
              ? 'bg-background/20 text-background'
              : 'bg-emerald-950/50 text-emerald-300',
          )}
        >
          {tab.scheduledCount}
        </span>
      )}
    </button>
  );
}

function StatusDot({
  drafting,
  active,
  scheduled,
  subStep,
  accentColor,
}: {
  drafting: boolean;
  active: boolean;
  scheduled: boolean;
  subStep: TabSubStep;
  accentColor?: string;
}) {
  if (scheduled) {
    return (
      <span className="grid h-3 w-3 place-items-center rounded-full bg-emerald-500/80 text-background">
        <Check className="h-2.5 w-2.5" />
      </span>
    );
  }
  if (drafting) {
    return (
      <span
        className="h-2 w-2 animate-pulse rounded-full"
        style={{ backgroundColor: accentColor ?? '#a1a1aa' }}
      />
    );
  }
  if (active) {
    return (
      <span
        className="h-2 w-2 rounded-full"
        style={{ backgroundColor: accentColor ?? '#a1a1aa' }}
      />
    );
  }
  // Pending — different stroke for each substep
  return (
    <span
      className={cn(
        'h-2 w-2 rounded-full border',
        subStep === 'briefing' && 'border-muted-foreground',
        subStep === 'form' && 'border-foreground/60',
        subStep === 'session' && 'border-foreground',
      )}
    />
  );
}

// ---- per-tab panel ----

function TabPanel({
  tab,
  idx,
  brand,
  canonicalCount,
  briefingMode,
  onChangeInput,
  onSendRefinement,
  onOpenForm,
  onBackToBriefing,
  onSessionCreated,
  onScheduled,
}: {
  tab: Tab;
  idx: number;
  brand: Brand;
  canonicalCount: number;
  briefingMode: 'auto' | 'manual';
  onChangeInput: (v: string) => void;
  onSendRefinement: () => void;
  onOpenForm: () => void;
  onBackToBriefing: () => void;
  onSessionCreated: (s: Session) => void;
  onScheduled: () => void;
}) {
  return (
    <>
      <div className="flex items-center justify-between">
        <p className="font-display text-xs italic uppercase tracking-[0.22em] text-muted-foreground">
          {formatLong(tab.date)}
          {tab.scheduledCount > 0 && (
            <span className="ml-2 text-emerald-400">
              · {tab.scheduledCount} scheduled
            </span>
          )}
        </p>
      </div>

      {tab.subStep === 'briefing' && (
        <BriefingPanel
          tab={tab}
          brand={brand}
          onChangeInput={onChangeInput}
          onSendRefinement={onSendRefinement}
          onOpenForm={onOpenForm}
        />
      )}

      {tab.subStep === 'form' && (
        <IdeationIntake
          initialValues={{
            campaignTheme: tab.latestDraft?.campaign_theme,
            specificMoment: tab.latestDraft?.specific_moment,
            toneNotes: tab.latestDraft?.tone_notes,
            additionalContext: tab.latestDraft?.additional_context,
            plannedDate: tab.date,
          }}
          draftedByAgent={tab.latestDraft !== null}
          embedded={{
            onSessionCreated,
            backLabel: briefingMode === 'auto' ? 'Back to briefing' : 'Back',
            onBack: briefingMode === 'auto' ? onBackToBriefing : undefined,
          }}
        />
      )}

      {tab.subStep === 'session' && tab.session && (
        <SessionView
          initialSession={tab.session}
          brand={brand}
          canonicalCount={canonicalCount}
          queueMode={{
            currentDate: tab.date,
            onScheduled,
          }}
        />
      )}
    </>
  );
}

function BriefingPanel({
  tab,
  brand,
  onChangeInput,
  onSendRefinement,
  onOpenForm,
}: {
  tab: Tab;
  brand: Brand;
  onChangeInput: (v: string) => void;
  onSendRefinement: () => void;
  onOpenForm: () => void;
}) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="flex flex-col gap-6"
    >
      <header className="flex flex-col gap-2">
        <h1 className="font-display text-3xl italic tracking-tight">
          Briefing for {formatLong(tab.date)}.
        </h1>
      </header>
      <div className="flex flex-col gap-4">
        {tab.chat.map((msg, i) => (
          <ChatBubble key={i} msg={msg} brandAccent={brand.accent_color} />
        ))}
        {tab.drafting && (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-foreground/40" />
            Thinking…
          </div>
        )}
        {tab.latestDraft && !tab.drafting && <DraftCard draft={tab.latestDraft} />}
        {tab.briefingError && (
          <div className="text-sm text-red-300">{tab.briefingError}</div>
        )}
      </div>
      <div className="flex flex-col gap-3 rounded-xl border border-border bg-surface px-5 py-4">
        <Textarea
          value={tab.operatorInput}
          onChange={(e) => onChangeInput(e.target.value)}
          rows={2}
          disabled={tab.drafting}
          placeholder='Push back, refine, or add context — e.g. "lean less on travel, more on recovery"'
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
              e.preventDefault();
              onSendRefinement();
            }
          }}
        />
        <div className="flex items-center justify-end gap-2">
          <Button
            variant="ghost"
            onClick={onSendRefinement}
            disabled={tab.drafting || tab.operatorInput.trim().length === 0}
          >
            <Send className="h-4 w-4" /> Send refinement
          </Button>
          <Button
            onClick={onOpenForm}
            disabled={tab.drafting || !tab.latestDraft}
            size="lg"
          >
            Looks good — open the form
            <ArrowRight className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </motion.section>
  );
}

function ChatBubble({
  msg,
  brandAccent,
}: {
  msg: ChatMsg;
  brandAccent?: string;
}) {
  if (msg.role === 'agent') {
    return (
      <div className="flex items-start gap-3">
        <span
          className="mt-1.5 h-2 w-2 shrink-0 rounded-full"
          style={{ backgroundColor: brandAccent ?? '#a1a1aa' }}
        />
        <p className="whitespace-pre-line text-sm leading-relaxed text-foreground">
          {msg.content}
        </p>
      </div>
    );
  }
  return (
    <div className="ml-5 flex items-start gap-3">
      <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-muted-foreground/40" />
      <p className="whitespace-pre-line text-sm leading-relaxed text-muted-foreground">
        {msg.content}
      </p>
    </div>
  );
}

function DraftCard({ draft }: { draft: Draft }) {
  return (
    <div className="ml-5 flex flex-col gap-3 rounded-lg border border-border bg-surface p-4 text-sm">
      <DraftField label="Theme" value={draft.campaign_theme} />
      <DraftField label="Moment / hook" value={draft.specific_moment} />
      {draft.tone_notes && <DraftField label="Tone" value={draft.tone_notes} />}
      {draft.additional_context && (
        <DraftField label="Context" value={draft.additional_context} />
      )}
    </div>
  );
}

function DraftField({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
        {label}
      </span>
      <span className="whitespace-pre-line leading-relaxed">{value}</span>
    </div>
  );
}

function formatLong(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });
}

function formatChip(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}
