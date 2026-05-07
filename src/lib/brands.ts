import 'server-only';
import { getServerAnonSupabase } from '@/lib/supabase/server';
import type { Brand } from '@/lib/supabase/types';

/**
 * Server-side brand fetch. Returns [] when Supabase isn't configured yet
 * so the app shell still renders during local setup.
 */
export async function getAllBrands(): Promise<Brand[]> {
  const supabase = getServerAnonSupabase();
  if (!supabase) return [];

  const { data, error } = await supabase
    .from('brands')
    .select('*')
    .order('name', { ascending: true });

  if (error) {
    console.warn('[brands] Supabase fetch failed:', error.message);
    return [];
  }
  return data ?? [];
}
