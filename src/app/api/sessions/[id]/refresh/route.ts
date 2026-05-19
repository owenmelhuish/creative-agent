import { type NextRequest } from 'next/server';
import { getServiceSupabase } from '@/lib/supabase/server';
import { fail, notFound, ok } from '@/lib/library/api';
import type { Session } from '@/lib/supabase/types';

export const runtime = 'nodejs';

/**
 * POST /api/sessions/[id]/refresh
 *
 * "Generate another idea" within the same session. Clears the working card
 * pair + decision state and bumps the session back to 'generating' so the
 * client re-triggers the generate flow. The original intake, clarifying
 * exchange, and uploaded creative are preserved, so the agent has full
 * continuity with what was decided earlier in this session — past
 * decisions surface via the assembled context (recent accepted /
 * rejected) in the system prompt.
 */
export async function POST(
  _request: NextRequest,
  { params }: { params: { id: string } },
) {
  const supabase = getServiceSupabase();
  try {
    const { data: session, error } = await supabase
      .from('sessions')
      .select('id')
      .eq('id', params.id)
      .maybeSingle();
    if (error) throw error;
    if (!session) return notFound('Session not found');

    const { data: updated, error: updateErr } = await supabase
      .from('sessions')
      .update({
        stage: 'generating',
        generated_cards: null,
        decision: null,
        rejection_reasons: null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', params.id)
      .select()
      .single();
    if (updateErr) throw updateErr;

    return ok({ session: updated as Session });
  } catch (err) {
    return fail(err, 'Failed to refresh session');
  }
}
