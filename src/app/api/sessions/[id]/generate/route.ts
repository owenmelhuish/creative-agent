import { type NextRequest } from 'next/server';
import { getServiceSupabase } from '@/lib/supabase/server';
import { bad, fail, notFound, ok } from '@/lib/library/api';
import { generateCards } from '@/lib/agent/generate';
import type { Session } from '@/lib/supabase/types';

export const runtime = 'nodejs';
// Sonnet 4.5 with 12-15 image inputs takes ~20-40s; keep headroom.
export const maxDuration = 120;

export async function POST(
  _request: NextRequest,
  { params }: { params: { id: string } },
) {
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

    // Idempotent — if the session already has cards, return them.
    if (s.generated_cards && s.generated_cards.length > 0) {
      return ok({ session: s });
    }

    if (s.pipeline === 'copywriting' && !s.reference_image_url) {
      return bad('Copywriting session has no uploaded creative');
    }

    const result = await generateCards({
      brandId: s.brand_id,
      pipeline: s.pipeline,
      intake: s.intake_data,
      uploadedCreativeUrl: s.reference_image_url,
      clarifyingChat: s.clarifying_chat,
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
    // Mark session back to intake so the user can retry instead of being stranded.
    try {
      await supabase
        .from('sessions')
        .update({ stage: 'intake', updated_at: new Date().toISOString() })
        .eq('id', params.id);
    } catch {
      /* swallow — primary error is the one to surface */
    }
    return fail(err, 'Generation failed');
  }
}
