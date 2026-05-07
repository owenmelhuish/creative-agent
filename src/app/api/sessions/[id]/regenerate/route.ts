import { type NextRequest } from 'next/server';
import { getServiceSupabase } from '@/lib/supabase/server';
import { bad, fail, notFound, ok } from '@/lib/library/api';
import { generateCards } from '@/lib/agent/generate';
import type { Session } from '@/lib/supabase/types';

export const runtime = 'nodejs';
export const maxDuration = 120;

/**
 * POST /api/sessions/[id]/regenerate
 * Both-rejected → feedback → regenerate flow per SPEC-2.md §4 Stage 6.
 * Clears the previous card pair, decision, and rejection_reasons; regenerates
 * with the operator's feedback injected as a REGENERATION FEEDBACK section
 * in the system prompt.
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
  const body = payload as { feedback?: unknown };
  if (typeof body.feedback !== 'string' || body.feedback.trim().length === 0) {
    return bad('feedback is required');
  }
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

    if (s.pipeline === 'copywriting' && !s.reference_image_url) {
      return bad('Copywriting session has no uploaded creative');
    }

    // Reset card pair + decision so the new generation lands in 'reviewing'.
    await supabase
      .from('sessions')
      .update({
        stage: 'generating',
        generated_cards: null,
        decision: null,
        rejection_reasons: null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', params.id);

    const result = await generateCards({
      brandId: s.brand_id,
      pipeline: s.pipeline,
      intake: s.intake_data,
      uploadedCreativeUrl: s.reference_image_url,
      clarifyingChat: s.clarifying_chat,
      regenFeedback: feedback,
    });

    const { data: updated, error: updateErr } = await supabase
      .from('sessions')
      .update({
        stage: 'reviewing',
        generated_cards: result.cards,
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
    try {
      await supabase
        .from('sessions')
        .update({ stage: 'reviewing', updated_at: new Date().toISOString() })
        .eq('id', params.id);
    } catch {
      /* swallow */
    }
    return fail(err, 'Regeneration failed');
  }
}
