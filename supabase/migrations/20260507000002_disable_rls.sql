-- =====================================================================
-- Disable RLS on the eight public tables.
--
-- v1 has no auth (open URL trust model — PUSH-internal). The Next.js app
-- reads brand-level data via the anon role and writes via the service role.
-- New Supabase projects enable RLS by default on public schema tables,
-- which blocks the anon reads. We explicitly disable RLS here to match the
-- "no policies on these tables" stance documented in the initial schema.
--
-- If/when v2 introduces auth, this migration becomes obsolete and per-table
-- policies (or RLS-on with helper functions) replace it.
-- =====================================================================

alter table public.brands             disable row level security;
alter table public.brand_knowledge    disable row level security;
alter table public.products           disable row level security;
alter table public.forbidden_claims   disable row level security;
alter table public.reference_posts    disable row level security;
alter table public.sessions           disable row level security;
alter table public.approved_posts     disable row level security;
alter table public.card_decisions     disable row level security;
