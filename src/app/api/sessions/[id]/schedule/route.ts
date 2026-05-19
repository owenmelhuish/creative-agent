import { type NextRequest } from 'next/server';
import { getServiceSupabase } from '@/lib/supabase/server';
import { bad, fail, notFound, ok } from '@/lib/library/api';
import type { ApprovedPost, GeneratedCard, Session } from '@/lib/supabase/types';

export const runtime = 'nodejs';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const ISO_TIME = /^\d{2}:\d{2}(:\d{2})?$/;

/**
 * POST /api/sessions/[id]/schedule
 *
 * Schedule a single card by position. Per-card independent scheduling:
 * either or both cards in a pair can be accepted+scheduled. Each call:
 *   1. Inserts a card_decisions row (decision='accepted') for the
 *      scheduled card — training signal.
 *   2. Inserts an approved_posts row landing it on the calendar.
 *   3. Updates session.updated_at; does NOT lock session.stage so the
 *      operator can keep working on the other card if it's still pending.
 *
 * Body: { position: 'a' | 'b', date: 'YYYY-MM-DD', time?: 'HH:MM' }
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
  const body = payload as { date?: unknown; time?: unknown; position?: unknown };

  if (body.position !== 'a' && body.position !== 'b') {
    return bad('position must be "a" or "b"');
  }
  if (typeof body.date !== 'string' || !ISO_DATE.test(body.date)) {
    return bad('Date must be in YYYY-MM-DD');
  }
  let time: string | null = null;
  if (typeof body.time === 'string' && body.time.length > 0) {
    if (!ISO_TIME.test(body.time)) return bad('Time must be HH:MM');
    time = body.time.length === 5 ? `${body.time}:00` : body.time;
  }
  const position = body.position as 'a' | 'b';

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
    const accepted = cards.find((c) => c.position === position);
    if (!accepted) return bad(`No card at position "${position}"`);

    const { error: decisionErr } = await supabase.from('card_decisions').insert({
      session_id: s.id,
      brand_id: s.brand_id,
      pipeline: s.pipeline,
      card_position: position,
      card_content: accepted as GeneratedCard,
      decision: 'accepted',
      rejection_reason: null,
    });
    if (decisionErr) throw decisionErr;

    const { data: approved, error: insertErr } = await supabase
      .from('approved_posts')
      .insert({
        brand_id: s.brand_id,
        session_id: s.id,
        card_data: accepted as GeneratedCard,
        reference_image_url: s.reference_image_url,
        scheduled_for: body.date,
        scheduled_time: time,
      })
      .select()
      .single();
    if (insertErr) throw insertErr;

    const { data: updated, error: updateErr } = await supabase
      .from('sessions')
      .update({ updated_at: new Date().toISOString() })
      .eq('id', params.id)
      .select()
      .single();
    if (updateErr) throw updateErr;

    return ok({
      approvedPost: approved as ApprovedPost,
      session: updated as Session,
    });
  } catch (err) {
    return fail(err, 'Failed to schedule');
  }
}
