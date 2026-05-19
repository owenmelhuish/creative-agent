import { type NextRequest } from 'next/server';
import { getServiceSupabase } from '@/lib/supabase/server';
import { bad, fail, notFound, ok } from '@/lib/library/api';
import { generateCards } from '@/lib/agent/generate';
import type { GeneratedCard, Session } from '@/lib/supabase/types';

export const runtime = 'nodejs';
export const maxDuration = 120;

type Body = {
  position?: 'a' | 'b';
  feedback?: string;
};

/**
 * POST /api/sessions/[id]/regenerate-card
 *
 * Per-card regeneration with feedback. The operator rejects ONE of the two
 * cards (leaving the other intact), provides feedback, and gets a fresh
 * card at that position. The kept card remains untouched.
 *
 * Effects:
 *   1. Inserts a card_decisions row for the rejected card (training signal).
 *   2. Calls the agent with a SINGLE-CARD REGENERATION system-prompt section
 *      that includes the rejected attempt and the operator's feedback.
 *   3. Replaces session.generated_cards[position] with the first new card
 *      from the regeneration result. Keeps the other position's card as-is.
 *   4. Clears any existing decision/rejection_reasons so the new pair is
 *      back in 'reviewing' state.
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
  const body = payload as Body;

  if (body.position !== 'a' && body.position !== 'b') return bad('position must be "a" or "b"');
  if (typeof body.feedback !== 'string' || body.feedback.trim().length === 0) {
    return bad('feedback is required');
  }
  const position = body.position;
  const feedback = body.feedback.trim();

  const supabase = getServiceSupabase();
  try {
    const { data: session, error } = await supabase
      .from('sessions')
      .select('*')
      .eq('id', params.id)
      .maybeSingle();
    if (error) throw error;
    if (!session) return notFound('Session not found');
    const s = session as Session;

    const cards = s.generated_cards ?? [];
    if (cards.length !== 2) return bad('Session has no card pair to regenerate');

    const cardA = cards.find((c) => c.position === 'a') ?? cards[0];
    const cardB = cards.find((c) => c.position === 'b') ?? cards[1];
    const rejected = position === 'a' ? cardA : cardB;
    const kept = position === 'a' ? cardB : cardA;

    if (s.pipeline === 'copywriting' && !s.reference_image_url) {
      return bad('Copywriting session has no uploaded creative');
    }

    // Log the rejection as training signal before regenerating.
    const { error: insErr } = await supabase.from('card_decisions').insert({
      session_id: s.id,
      brand_id: s.brand_id,
      pipeline: s.pipeline,
      card_position: position,
      card_content: rejected,
      decision: 'rejected',
      rejection_reason: feedback,
    });
    if (insErr) throw insErr;

    const result = await generateCards({
      brandId: s.brand_id,
      pipeline: s.pipeline,
      intake: s.intake_data,
      uploadedCreativeUrl: s.reference_image_url,
      clarifyingChat: s.clarifying_chat,
      perCardRegen: {
        position,
        previousCard: { caption: rejected.caption, rationale: rejected.rationale ?? null },
        feedback,
      },
    });

    // The agent returns two new options; take the first one as the replacement.
    const newCard: GeneratedCard = { ...result.cards[0], position };
    const nextPair: GeneratedCard[] =
      position === 'a' ? [newCard, { ...kept, position: 'b' }] : [{ ...kept, position: 'a' }, newCard];

    const { data: updated, error: updateErr } = await supabase
      .from('sessions')
      .update({
        stage: 'reviewing',
        generated_cards: nextPair,
        decision: null,
        rejection_reasons: null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', params.id)
      .select()
      .single();
    if (updateErr) throw updateErr;

    return ok({
      session: updated as Session,
      unresolvedComplianceViolations: result.unresolvedComplianceViolations,
    });
  } catch (err) {
    return fail(err, 'Per-card regeneration failed');
  }
}
