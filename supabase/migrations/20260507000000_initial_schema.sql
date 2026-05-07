-- =====================================================================
-- PUSH Creative Director — initial schema
-- Mirrors SPEC-2.md §5 verbatim. v1 has no auth (open URL trust model);
-- RLS is left disabled on these public tables.
-- =====================================================================

create extension if not exists "pgcrypto";

-- ---------- brands ---------------------------------------------------
create table if not exists public.brands (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,                 -- 'sambucol-ca', 'promensil-ca'
  name text not null,                        -- 'Sambucol Canada'
  accent_color text not null,                -- hex, used for UI theming
  ig_handle text,                            -- '@sambucolcanada' for mockup display
  grid_composite_url text,                   -- Supabase Storage URL for auto-generated brand grid
  grid_composite_updated_at timestamptz,
  created_at timestamptz default now()
);

-- ---------- brand_knowledge -----------------------------------------
create table if not exists public.brand_knowledge (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid references public.brands(id) on delete cascade,
  doc_type text not null,                    -- 'foundation' | 'voice' | 'audience' | 'visual_identity'
  content text not null,                     -- markdown
  updated_at timestamptz default now()
);

-- ---------- products -------------------------------------------------
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid references public.brands(id) on delete cascade,
  name text not null,
  description text,
  key_claims text                            -- markdown list of approved claims
);

-- ---------- forbidden_claims ----------------------------------------
create table if not exists public.forbidden_claims (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid references public.brands(id) on delete cascade,
  phrase text not null,
  pattern text,                              -- optional regex
  reason text                                -- explanation for ops/agent context
);

-- ---------- reference_posts ------------------------------------------
create table if not exists public.reference_posts (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid references public.brands(id) on delete cascade,
  source text not null,                      -- 'seeded' | 'approved'
  reference_image_url text not null,         -- REQUIRED in v2 — Supabase Storage URL
  on_image_headline text,
  on_image_cta text,
  caption text not null,
  hashtags text[] not null,
  creative_direction text,
  notes text,
  is_canonical_example boolean default false,
  created_at timestamptz default now()
);

-- ---------- sessions -------------------------------------------------
create table if not exists public.sessions (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid references public.brands(id) on delete cascade,
  pipeline text not null,                    -- 'ideation' | 'copywriting'
  stage text not null,                       -- 'intake' | 'clarifying' | 'generating' | 'reviewing' | 'decided' | 'scheduled'
  intake_data jsonb not null,
  reference_image_url text,                  -- copywriting pipeline only
  clarifying_chat jsonb,
  generated_cards jsonb,
  decision text,                             -- 'card_a' | 'card_b' | 'both_rejected'
  rejection_reasons jsonb,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- ---------- approved_posts ------------------------------------------
create table if not exists public.approved_posts (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid references public.brands(id) on delete cascade,
  session_id uuid references public.sessions(id),
  card_data jsonb not null,
  reference_image_url text,
  scheduled_for date not null,
  scheduled_time time,
  created_at timestamptz default now()
);

-- ---------- card_decisions ------------------------------------------
create table if not exists public.card_decisions (
  id uuid primary key default gen_random_uuid(),
  session_id uuid references public.sessions(id) on delete cascade,
  brand_id uuid references public.brands(id),
  pipeline text not null,
  card_position text not null,               -- 'a' | 'b'
  card_content jsonb not null,
  decision text not null,                    -- 'accepted' | 'rejected'
  rejection_reason text,
  created_at timestamptz default now()
);

-- ---------- indexes --------------------------------------------------
create index if not exists idx_brand_knowledge_brand_id on public.brand_knowledge(brand_id);
create index if not exists idx_products_brand_id on public.products(brand_id);
create index if not exists idx_forbidden_claims_brand_id on public.forbidden_claims(brand_id);
create index if not exists idx_reference_posts_brand_id on public.reference_posts(brand_id);
create index if not exists idx_reference_posts_canonical
  on public.reference_posts(is_canonical_example)
  where is_canonical_example = true;
create index if not exists idx_sessions_brand_id on public.sessions(brand_id);
create index if not exists idx_approved_posts_brand_id on public.approved_posts(brand_id);
create index if not exists idx_approved_posts_scheduled_for
  on public.approved_posts(scheduled_for);
create index if not exists idx_card_decisions_brand_id on public.card_decisions(brand_id);
create index if not exists idx_card_decisions_session_id on public.card_decisions(session_id);
