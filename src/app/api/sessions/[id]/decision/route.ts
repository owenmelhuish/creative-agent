import { type NextRequest } from 'next/server';
import { getServiceSupabase } from '@/lib/supabase/server';
import { bad, fail, notFound, ok } from '@/lib/library/api';
import type { GeneratedCard, Session, SessionDecision } from '@/lib/supabase/types';

export const runtime = 'nodejs';

type DecisionBody = {
  decision: SessionDecision;
  rejectionReasonA?: string | null;
  rejectionReasonB?: string | null;
};

/**
 * POST /api/sessions/[id]/decision
 * Records the operator's accept/reject choice. Writes one card_decisions
 * row per card (the rejected card alongside the accepted one — both are
 * training signal) and updates session.decision + session.stage.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } },
) {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return bad('Invalid JSON');
  }
  if (typeof payload !== 'object' || payload === null) return bad('Invalid payload');
  const body = payload as Partial<DecisionBody>;

  if (
    body.decision !== 'card_a' &&
    body.decision !== 'card_b' &&
    body.decision !== 'both_rejected'
  ) {
    return bad('Invalid decision');
  }
  const decision = body.decision as SessionDecision;

  try {
    const supabase = getServiceSupabase();

    const { data: session, error } = await supabase
      .from('sessions')
      .select('*')
      .eq('id', params.id)
      .maybeSingle();
    if (error) throw error;
    if (!session) return notFound('Session not found');
    const s = session as Session;
    const cards = s.generated_cards ?? [];
    if (cards.length !== 2) return bad('Session has no card pair to decide on');

    const cardA = cards.find((c) => c.position === 'a') ?? cards[0];
    const cardB = cards.find((c) => c.position === 'b') ?? cards[1];

    const decisionRows = buildDecisionRows({
      sessionId: s.id,
      brandId: s.brand_id,
      pipeline: s.pipeline,
      cardA,
      cardB,
      decision,
      reasonA: body.rejectionReasonA ?? null,
      reasonB: body.rejectionReasonB ?? null,
    });

    const { error: insertErr } = await supabase.from('card_decisions').insert(decisionRows);
    if (insertErr) throw insertErr;

    const { data: updated, error: updateErr } = await supabase
      .from('sessions')
      .update({
        decision,
        stage: decision === 'both_rejected' ? 'reviewing' : 'decided',
        rejection_reasons: {
          a: body.rejectionReasonA ?? undefined,
          b: body.rejectionReasonB ?? undefined,
        },
        updated_at: new Date().toISOString(),
      })
      .eq('id', params.id)
      .select()
      .single();
    if (updateErr) throw updateErr;

    return ok({ session: updated as Session });
  } catch (err) {
    return fail(err, 'Failed to record decision');
  }
}

function buildDecisionRows(opts: {
  sessionId: string;
  brandId: string;
  pipeline: Session['pipeline'];
  cardA: GeneratedCard;
  cardB: GeneratedCard;
  decision: SessionDecision;
  reasonA: string | null;
  reasonB: string | null;
}) {
  const rowFor = (
    position: 'a' | 'b',
    card: GeneratedCard,
    accepted: boolean,
    reason: string | null,
  ) => ({
    session_id: opts.sessionId,
    brand_id: opts.brandId,
    pipeline: opts.pipeline,
    card_position: position,
    card_content: card,
    decision: (accepted ? 'accepted' : 'rejected') as 'accepted' | 'rejected',
    rejection_reason: accepted ? null : reason,
  });

  if (opts.decision === 'card_a') {
    return [rowFor('a', opts.cardA, true, null), rowFor('b', opts.cardB, false, opts.reasonB)];
  }
  if (opts.decision === 'card_b') {
    return [rowFor('a', opts.cardA, false, opts.reasonA), rowFor('b', opts.cardB, true, null)];
  }
  return [
    rowFor('a', opts.cardA, false, opts.reasonA),
    rowFor('b', opts.cardB, false, opts.reasonB),
  ];
}
