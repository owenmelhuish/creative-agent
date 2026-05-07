import 'server-only';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/supabase/types';

/**
 * Service-role Supabase client. Server-only.
 * Used by API routes, the seed script, and the brand-grid generator.
 * Bypasses RLS — never invoke from a Client Component.
 */
export function getServiceSupabase(): SupabaseClient<Database> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.');
  }
  return createClient<Database>(url, serviceKey, {
    auth: { persistSession: false },
  });
}

/**
 * Anon-key Supabase client for use in Server Components / Route Handlers
 * where service-role access is unnecessary (e.g. reading public brand list).
 */
export function getServerAnonSupabase(): SupabaseClient<Database> | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;
  return createClient<Database>(url, anonKey, {
    auth: { persistSession: false },
  });
}
