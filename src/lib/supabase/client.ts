import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/supabase/types';

let cached: SupabaseClient<Database> | null = null;

/**
 * Browser-side Supabase client (anon key).
 * Used only for direct reads from Client Components. Writes and Anthropic
 * calls always go through Next.js API routes using the server client.
 */
export function getBrowserSupabase(): SupabaseClient<Database> {
  if (cached) return cached;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    throw new Error(
      'Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY. Copy .env.example to .env.local.',
    );
  }
  cached = createClient<Database>(url, anonKey);
  return cached;
}
