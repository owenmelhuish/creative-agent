'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { MessageCircleQuestion, Sparkles } from 'lucide-react';
import { useBrand } from '@/components/app-shell/brand-context';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { LeanIntoPicker } from './lean-into-picker';
import { PlannedDateField } from './planned-date-field';
import type { Product, Session } from '@/lib/supabase/types';

export type IdeationIntakeInitialValues = {
  campaignTheme?: string;
  specificMoment?: string;
  additionalContext?: string;
  toneNotes?: string;
  plannedDate?: string | null;
};

/**
 * Optional embedded mode for the multi-date wizard. When provided, the
 * form returns the created session to the parent instead of doing a
 * router.push to /sessions/[id], and the Back button uses the provided
 * callback (so the operator can return to the briefing step in-place).
 */
export type IdeationIntakeEmbedded = {
  onSessionCreated: (session: Session) => void;
  backLabel?: string;
  onBack?: () => void;
};

export function IdeationIntake({
  initialValues,
  draftedByAgent,
  embedded,
}: {
  initialValues?: IdeationIntakeInitialValues;
  draftedByAgent?: boolean;
  embedded?: IdeationIntakeEmbedded;
} = {}) {
  const router = useRouter();
  const { currentBrand } = useBrand();
  const [products, setProducts] = useState<Product[]>([]);
  const [productId, setProductId] = useState('');
  const [campaignTheme, setCampaignTheme] = useState(initialValues?.campaignTheme ?? '');
  const [specificMoment, setSpecificMoment] = useState(initialValues?.specificMoment ?? '');
  const [additionalContext, setAdditionalContext] = useState(
    initialValues?.additionalContext ?? '',
  );
  const [toneNotes, setToneNotes] = useState(initialValues?.toneNotes ?? '');
  const [leanIntoIds, setLeanIntoIds] = useState<string[]>([]);
  const [plannedDate, setPlannedDate] = useState<string | null>(
    initialValues?.plannedDate ?? null,
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Escape-hatch state
  const [previewing, setPreviewing] = useState(false);
  const [previewQuestions, setPreviewQuestions] = useState<string[]>([]);
  const [previewAnswers, setPreviewAnswers] = useState<Record<number, string>>({});

  useEffect(() => {
    if (!currentBrand) return;
    let aborted = false;
    fetch(`/api/library/products?brandId=${currentBrand.id}`)
      .then((r) => r.json())
      .then((data: { products: Product[] }) => {
        if (!aborted) setProducts(data.products ?? []);
      })
      .catch(() => {});
    return () => {
      aborted = true;
    };
  }, [currentBrand]);

  function buildIntake() {
    return {
      product_id: productId || null,
      campaign_theme: campaignTheme || null,
      specific_moment: specificMoment || null,
      additional_context: additionalContext || null,
      tone_notes: toneNotes || null,
      planned_for_date: plannedDate,
      lean_into_reference_ids: leanIntoIds.length > 0 ? leanIntoIds : null,
    };
  }

  async function fetchPreview() {
    if (!currentBrand) return;
    setPreviewing(true);
    setError(null);
    try {
      const res = await fetch('/api/sessions/preview-questions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          brandId: currentBrand.id,
          pipeline: 'ideation',
          intake: buildIntake(),
        }),
      });
      const data: { questions?: string[]; error?: string } = await res.json();
      if (!res.ok || !data.questions) {
        throw new Error(data.error ?? `HTTP ${res.status}`);
      }
      setPreviewQuestions(data.questions);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setPreviewQuestions([]);
    } finally {
      setPreviewing(false);
    }
  }

  function appendPreviewAnswers(base: string): string {
    const answered = previewQuestions
      .map((q, i) => {
        const ans = (previewAnswers[i] ?? '').trim();
        return ans.length > 0 ? `Q: ${q}\nA: ${ans}` : null;
      })
      .filter((s): s is string => s !== null);
    if (answered.length === 0) return base;
    const block = `Operator answered the agent's preview questions:\n${answered.join('\n\n')}`;
    return base.trim().length > 0 ? `${base.trim()}\n\n${block}` : block;
  }

  async function submit() {
    if (!currentBrand) return;
    if (campaignTheme.trim().length === 0 && specificMoment.trim().length === 0) {
      setError('Add a campaign theme or a specific moment to anchor the brief.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append('brandId', currentBrand.id);
      fd.append('pipeline', 'ideation');
      if (productId) fd.append('productId', productId);
      if (campaignTheme) fd.append('campaignTheme', campaignTheme);
      if (specificMoment) fd.append('specificMoment', specificMoment);
      const merged = appendPreviewAnswers(additionalContext);
      if (merged) fd.append('additionalContext', merged);
      if (toneNotes) fd.append('toneNotes', toneNotes);
      if (plannedDate) fd.append('plannedForDate', plannedDate);
      if (leanIntoIds.length > 0) {
        fd.append('leanIntoReferenceIds', JSON.stringify(leanIntoIds));
      }

      const res = await fetch('/api/sessions', { method: 'POST', body: fd });
      const data: { session?: Session; error?: string } = await res.json();
      if (!res.ok || !data.session) throw new Error(data.error ?? `HTTP ${res.status}`);
      if (embedded) {
        embedded.onSessionCreated(data.session);
      } else {
        router.push(`/sessions/${data.session.id}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setSubmitting(false);
    }
  }

  const showPreview = previewQuestions.length > 0;

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-2">
        <p className="font-display text-xs italic uppercase tracking-[0.22em] text-muted-foreground">
          Stage 2 — Creative Brief
          {currentBrand ? ` · ${currentBrand.name}` : ''}
        </p>
        <h1 className="font-display text-4xl italic tracking-tight">
          {draftedByAgent ? 'Review the brief.' : "What's the brief?"}
        </h1>
        {draftedByAgent && (
          <p className="max-w-prose text-sm text-muted-foreground">
            Agent-drafted from the date you picked. Edit anything that feels off, then continue.
          </p>
        )}
      </header>

      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="i-theme">Campaign theme / month focus</Label>
          <Input
            id="i-theme"
            value={campaignTheme}
            onChange={(e) => setCampaignTheme(e.target.value)}
            placeholder="e.g. Cold-and-flu season, Mother's Day, Back to school"
            disabled={submitting}
          />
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
          <Label htmlFor="i-moment">Specific moment or angle</Label>
          <Input
            id="i-moment"
            value={specificMoment}
            onChange={(e) => setSpecificMoment(e.target.value)}
            placeholder="A particular insight, story, or hook"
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
            placeholder="Anything else worth knowing — constraints, things to avoid…"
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
            They get extra weight in both the system prompt and the agent's visual input.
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

      <AnimatePresence>
        {showPreview && (
          <motion.div
            key="preview"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.3 }}
            className="overflow-hidden"
          >
            <div className="flex flex-col gap-4 rounded-xl border border-border bg-surface p-5">
              <div className="flex flex-col gap-1">
                <p className="font-display text-xs italic uppercase tracking-[0.22em] text-muted-foreground">
                  What I'd ask
                </p>
                <p className="text-sm text-muted-foreground">
                  Answer any/all — your responses are merged into the brief.
                </p>
              </div>
              {previewQuestions.map((q, i) => (
                <div key={i} className="flex flex-col gap-1.5">
                  <p className="text-sm">{q}</p>
                  <Textarea
                    value={previewAnswers[i] ?? ''}
                    onChange={(e) =>
                      setPreviewAnswers((prev) => ({ ...prev, [i]: e.target.value }))
                    }
                    rows={2}
                    placeholder="(optional)"
                    disabled={submitting}
                  />
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {error && <div className="text-sm text-red-300">{error}</div>}

      <div className="flex items-center justify-between gap-3">
        <Button
          variant="ghost"
          onClick={fetchPreview}
          disabled={submitting || previewing || !currentBrand}
        >
          <MessageCircleQuestion className="h-4 w-4" />
          {previewing ? 'Thinking…' : showPreview ? 'Refresh questions' : 'What would you ask me?'}
        </Button>
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            disabled={submitting}
            onClick={() => (embedded?.onBack ? embedded.onBack() : router.back())}
          >
            {embedded?.backLabel ?? 'Back'}
          </Button>
          <Button onClick={submit} disabled={submitting || !currentBrand}>
            <Sparkles className="h-4 w-4" />
            {submitting ? 'Starting session…' : 'Continue'}
          </Button>
        </div>
      </div>
    </div>
  );
}
