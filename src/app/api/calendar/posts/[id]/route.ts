import { type NextRequest } from 'next/server';
import { getServiceSupabase } from '@/lib/supabase/server';
import { bad, fail, ok } from '@/lib/library/api';

export const runtime = 'nodejs';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const ISO_TIME = /^\d{2}:\d{2}(:\d{2})?$/;

export async function PATCH(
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

  const update: { scheduled_for?: string; scheduled_time?: string | null } = {};
  if (body.date !== undefined) {
    if (typeof body.date !== 'string' || !ISO_DATE.test(body.date)) {
      return bad('date must be YYYY-MM-DD');
    }
    update.scheduled_for = body.date;
  }
  if (body.time !== undefined) {
    if (body.time === null || body.time === '') {
      update.scheduled_time = null;
    } else if (typeof body.time === 'string' && ISO_TIME.test(body.time)) {
      update.scheduled_time = body.time.length === 5 ? `${body.time}:00` : body.time;
    } else {
      return bad('time must be HH:MM or null');
    }
  }
  if (Object.keys(update).length === 0) return bad('Nothing to update');

  try {
    const supabase = getServiceSupabase();
    const { data, error } = await supabase
      .from('approved_posts')
      .update(update)
      .eq('id', params.id)
      .select()
      .single();
    if (error) throw error;
    return ok({ post: data });
  } catch (err) {
    return fail(err, 'Failed to reschedule post');
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: { id: string } },
) {
  try {
    const supabase = getServiceSupabase();
    const { error } = await supabase.from('approved_posts').delete().eq('id', params.id);
    if (error) throw error;
    return ok({ ok: true });
  } catch (err) {
    return fail(err, 'Failed to unschedule post');
  }
}
