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

  const update: { name?: string; description?: string | null; key_claims?: string | null } = {};
  if (typeof body.name === 'string') update.name = body.name.trim();
  if ('description' in body) update.description = optionalString(body.description);
  if ('keyClaims' in body) update.key_claims = optionalString(body.keyClaims);

  if (Object.keys(update).length === 0) return bad('No fields to update');

  try {
    const supabase = getServiceSupabase();
    const { data, error } = await supabase
      .from('products')
      .update(update)
      .eq('id', params.id)
      .select()
      .single();
    if (error) throw error;
    return ok({ product: data });
  } catch (err) {
    return fail(err, 'Failed to update product');
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: { id: string } },
) {
  try {
    const supabase = getServiceSupabase();
    const { error } = await supabase.from('products').delete().eq('id', params.id);
    if (error) throw error;
    return ok({ ok: true });
  } catch (err) {
    return fail(err, 'Failed to delete product');
  }
}
