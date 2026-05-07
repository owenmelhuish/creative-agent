import { type NextRequest } from 'next/server';
import { getServiceSupabase } from '@/lib/supabase/server';
import { bad, fail, notFound, ok } from '@/lib/library/api';
import type { ApprovedPost, GeneratedCard, Session } from '@/lib/supabase/types';

export const runtime = 'nodejs';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const ISO_TIME = /^\d{2}:\d{2}(:\d{2})?$/;

/**
 * POST /api/sessions/[id]/schedule
 * Writes an approved_posts row from the accepted card and bumps the
 * session to stage='scheduled'. Operator can only schedule when there's
 * a recorded decision pointing to one of the two cards.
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
  const body = payload as { date?: unknown; time?: unknown };

  if (typeof body.date !== 'string' || !ISO_DATE.test(body.date)) {
    return bad('Date must be in YYYY-MM-DD');
  }
  let time: string | null = null;
  if (typeof body.time === 'string' && body.time.length > 0) {
    if (!ISO_TIME.test(body.time)) return bad('Time must be HH:MM');
    time = body.time.length === 5 ? `${body.time}:00` : body.time;
  }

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

    if (s.decision !== 'card_a' && s.decision !== 'card_b') {
      return bad('Cannot schedule until a card is accepted');
    }
    const cards = s.generated_cards ?? [];
    const acceptedPosition = s.decision === 'card_a' ? 'a' : 'b';
    const accepted = cards.find((c) => c.position === acceptedPosition);
    if (!accepted) return bad('Accepted card not found in session');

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

    const { error: stageErr } = await supabase
      .from('sessions')
      .update({ stage: 'scheduled', updated_at: new Date().toISOString() })
      .eq('id', params.id);
    if (stageErr) throw stageErr;

    return ok({ approvedPost: approved as ApprovedPost });
  } catch (err) {
    return fail(err, 'Failed to schedule');
  }
}
