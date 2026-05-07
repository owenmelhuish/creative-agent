import { type NextRequest } from 'next/server';
import { getServiceSupabase } from '@/lib/supabase/server';
import { bad, fail, ok, optionalString } from '@/lib/library/api';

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
  const body = payload as Record<string, unknown>;

  const update: { phrase?: string; pattern?: string | null; reason?: string | null } = {};
  if (typeof body.phrase === 'string') update.phrase = body.phrase.trim();
  if ('pattern' in body) {
    const pattern = optionalString(body.pattern);
    if (pattern !== null) {
      try {
        new RegExp(pattern, 'i');
      } catch {
        return bad(`Invalid regex: ${pattern}`);
      }
    }
    update.pattern = pattern;
  }
  if ('reason' in body) update.reason = optionalString(body.reason);

  if (Object.keys(update).length === 0) return bad('No fields to update');

  try {
    const supabase = getServiceSupabase();
    const { data, error } = await supabase
      .from('forbidden_claims')
      .update(update)
      .eq('id', params.id)
      .select()
      .single();
    if (error) throw error;
    return ok({ claim: data });
  } catch (err) {
    return fail(err, 'Failed to update claim');
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: { id: string } },
) {
  try {
    const supabase = getServiceSupabase();
    const { error } = await supabase
      .from('forbidden_claims')
      .delete()
      .eq('id', params.id);
    if (error) throw error;
    return ok({ ok: true });
  } catch (err) {
    return fail(err, 'Failed to delete claim');
  }
}
