import { type NextRequest } from 'next/server';
import { getServiceSupabase } from '@/lib/supabase/server';
import { fail, notFound, ok } from '@/lib/library/api';

export const runtime = 'nodejs';

export async function GET(
  _request: NextRequest,
  { params }: { params: { id: string } },
) {
  try {
    const supabase = getServiceSupabase();
    const { data, error } = await supabase
      .from('sessions')
      .select('*')
      .eq('id', params.id)
      .maybeSingle();
    if (error) throw error;
    if (!data) return notFound('Session not found');
    return ok({ session: data });
  } catch (err) {
    return fail(err, 'Failed to load session');
  }
}
