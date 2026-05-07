# PUSH Creative Director Agent

A workspace tool for PUSH Media's creative team to develop boosted Instagram post content for client brands (initially Sambucol Canada and Promensil Canada), with an elite creative director / copywriter AI agent as their counterpart.

> **`SPEC-2.md` is the source of truth for this project.** This README is a setup guide; the spec is canonical. Read it before changing the build sequence or scope.

## Status

**Week 1 of 8 — foundation only.** App shell, database schema, storage buckets, brand seed. The pipelines, generation, decision UX, calendar, library admin, and stats land in Weeks 2–8 per `SPEC-2.md` §8.

## Stack

- **Next.js 14 (App Router)** · TypeScript (strict) · Tailwind CSS
- **shadcn/ui** primitives, customized (no out-of-box defaults)
- **Supabase** (Postgres + Storage)
- **Vercel AI SDK** (`@ai-sdk/anthropic`) for Claude Sonnet 4.5 calls — server-side only
- **Sharp** for the brand-grid composite (Week 2)
- **Framer Motion** for stage transitions
- **Geist** (UI/body) · **Fraunces** (editorial accents)

## Setup

### 1. Install

```bash
npm install
```

### 2. Configure environment

Copy `.env.example` to `.env.local` and fill in:

| Variable                          | Where to find it                                      |
| --------------------------------- | ------------------------------------------------------ |
| `ANTHROPIC_API_KEY`               | https://console.anthropic.com — server-only            |
| `NEXT_PUBLIC_SUPABASE_URL`        | Supabase project → Settings → API                      |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY`   | Supabase project → Settings → API                      |
| `SUPABASE_SERVICE_ROLE_KEY`       | Supabase project → Settings → API — **server-only**    |

`.env.local` is git-ignored. Never commit secrets.

### 3. Apply migrations

Two migration files live in `supabase/migrations/`:

1. `20260507000000_initial_schema.sql` — every table from `SPEC-2.md` §5 plus indexes
2. `20260507000001_storage_buckets.sql` — `reference-images`, `brand-grids`, `session-uploads` with public-read policies

Apply them via the Supabase CLI:

```bash
supabase link --project-ref <your-project-ref>
supabase db push
```

…or paste each file into the Supabase SQL editor in order.

### 4. Seed starter brands

```bash
npm run seed
```

Inserts **only** the two brand rows (Sambucol Canada, Promensil Canada). Brand knowledge, products, claims, and reference posts are seeded in Week 2.

### 5. Run dev server

```bash
npm run dev
```

App on http://localhost:3000

## Scripts

| Command              | What it does                                            |
| -------------------- | ------------------------------------------------------- |
| `npm run dev`        | Next.js dev server                                      |
| `npm run build`      | Production build                                        |
| `npm run start`      | Start the production build                              |
| `npm run type-check` | TypeScript without emit                                 |
| `npm run lint`       | Next.js ESLint                                          |
| `npm run seed`       | Upsert starter brand records                            |

## Project structure

```
src/
  app/
    api/                   Server-only API routes (Anthropic calls go here)
    sessions/new/          Stage 1 — placeholder until Week 3
    calendar/              Stage 7 — placeholder until Week 5
    library/               Stage 8 — placeholder until Week 2
    layout.tsx             Root layout: fonts, brand context, top bar
    page.tsx               Home / Stage 0
    globals.css            Editorial-dark tokens
  components/
    app-shell/             Top bar, brand selector, primary nav, brand context
    ui/                    shadcn primitives (added on demand)
  lib/
    supabase/              Browser + server clients, manual types
    brands.ts              Server-side brand fetch
    utils.ts               cn() helper
supabase/
  migrations/              Initial schema + storage bucket setup
scripts/
  seed.ts                  Brand seed (run with `npm run seed`)
```

## Operating constraints (from `SPEC-2.md` §10)

- **All Anthropic API calls go through `src/app/api/` route handlers.** Never client-side.
- **Strict TypeScript.** No `any` unless genuinely unavoidable.
- **Server Components by default.** Client Components only where interactivity demands.
- **Workspace, not chat.** The chat element appears only in Stage 3 (1–2 clarifying questions) and the both-rejected feedback moment. Do not introduce chat patterns elsewhere.
- **Editorial visual identity.** No Inter/Roboto/system fonts as primary. No out-of-box shadcn defaults. No generic AI tool aesthetics.
- **Vision inputs are non-negotiable** (Week 3+): every generation must include the brand-grid composite plus the canonical reference posts.

See `SPEC-2.md` for the full picture — pipelines, generation layer, design principles, and the "not in v1" boundaries.
