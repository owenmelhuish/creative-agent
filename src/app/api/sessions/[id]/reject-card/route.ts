import { type NextRequest } from 'next/server';
import { getServiceSupabase } from '@/lib/supabase/server';
import { bad, fail, notFound, ok } from '@/lib/library/api';
import type { GeneratedCard, Session } from '@/lib/supabase/types';

export const runtime = 'nodejs';

/**
 * POST /api/sessions/[id]/reject-card
 *
 * Records a per-card rejection (no regeneration). Writes a card_decisions
 * row so the rejection becomes training signal, but does NOT touch
 * session.generated_cards — the other card remains interactive, and the
 * rejected one stays visible but visually marked.
 *
 * Body: { position: 'a' | 'b', reason: string }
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
  const body = payload as { position?: unknown; reason?: unknown };

  if (body.position !== 'a' && body.position !== 'b') return bad('position must be "a" or "b"');
  if (typeof body.reason !== 'string' || body.reason.trim().length === 0) {
    return bad('reason is required');
  }
  const position = body.position as 'a' | 'b';
  const reason = body.reason.trim();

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
    const rejected = cards.find((c) => c.position === position);
    if (!rejected) return bad(`No card at position "${position}"`);

    const { error: insErr } = await supabase.from('card_decisions').insert({
      session_id: s.id,
      brand_id: s.brand_id,
      pipeline: s.pipeline,
      card_position: position,
      card_content: rejected as GeneratedCard,
      decision: 'rejected',
      rejection_reason: reason,
    });
    if (insErr) throw insErr;

    return ok({ ok: true });
  } catch (err) {
    return fail(err, 'Failed to reject card');
  }
}
