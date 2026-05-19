import { NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * TEMPORARY DEBUG ENDPOINT — remove after deploy verification.
 *
 * Reports which env vars are present at runtime WITHOUT echoing secret
 * values. Used to diagnose Vercel env var plumbing.
 */
export async function GET() {
  const checks = {
    NEXT_PUBLIC_SUPABASE_URL: {
      present: Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL),
      length: process.env.NEXT_PUBLIC_SUPABASE_URL?.length ?? 0,
      startsWith: process.env.NEXT_PUBLIC_SUPABASE_URL?.slice(0, 12) ?? null,
      endsWith: process.env.NEXT_PUBLIC_SUPABASE_URL?.slice(-12) ?? null,
    },
    NEXT_PUBLIC_SUPABASE_ANON_KEY: {
      present: Boolean(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY),
      length: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.length ?? 0,
      startsWith: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.slice(0, 12) ?? null,
    },
    SUPABASE_SERVICE_ROLE_KEY: {
      present: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY),
      length: process.env.SUPABASE_SERVICE_ROLE_KEY?.length ?? 0,
      startsWith: process.env.SUPABASE_SERVICE_ROLE_KEY?.slice(0, 12) ?? null,
    },
    ANTHROPIC_API_KEY: {
      present: Boolean(process.env.ANTHROPIC_API_KEY),
      length: process.env.ANTHROPIC_API_KEY?.length ?? 0,
      startsWith: process.env.ANTHROPIC_API_KEY?.slice(0, 12) ?? null,
    },
  };

  // Try a live anon-key Supabase fetch right here to surface the actual error.
  let supabaseProbe: { ok: boolean; status?: number; body?: string; error?: string } = {
    ok: false,
    error: 'not attempted',
  };
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (url && anon) {
    try {
      const res = await fetch(`${url}/rest/v1/brands?select=id,slug,name`, {
        headers: { apikey: anon, Authorization: `Bearer ${anon}` },
        cache: 'no-store',
      });
      const text = await res.text();
      supabaseProbe = {
        ok: res.ok,
        status: res.status,
        body: text.length > 400 ? text.slice(0, 400) + '…' : text,
      };
    } catch (err) {
      supabaseProbe = {
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  } else {
    supabaseProbe = { ok: false, error: 'env vars missing — see checks above' };
  }

  return NextResponse.json({
    deployedAt: new Date().toISOString(),
    runtime: 'nodejs',
    region: process.env.VERCEL_REGION ?? '(unknown)',
    env: checks,
    supabaseProbe,
  });
}
