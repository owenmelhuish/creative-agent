import { notFound } from 'next/navigation';
import { getServiceSupabase } from '@/lib/supabase/server';
import { SessionView } from '@/components/sessions/session-view';
import type { Brand, Session } from '@/lib/supabase/types';

export const dynamic = 'force-dynamic';

export default async function SessionPage({ params }: { params: { id: string } }) {
  const supabase = getServiceSupabase();

  const { data: session, error } = await supabase
    .from('sessions')
    .select('*')
    .eq('id', params.id)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to load session: ${error.message}`);
  }
  if (!session) notFound();

  const s = session as Session;

  const [{ data: brand }, { count }] = await Promise.all([
    supabase.from('brands').select('*').eq('id', s.brand_id).single(),
    supabase
      .from('reference_posts')
      .select('id', { count: 'exact', head: true })
      .eq('brand_id', s.brand_id)
      .eq('is_canonical_example', true),
  ]);

  if (!brand) notFound();

  return (
    <SessionView
      initialSession={s}
      brand={brand as Brand}
      canonicalCount={count ?? 0}
    />
  );
}
