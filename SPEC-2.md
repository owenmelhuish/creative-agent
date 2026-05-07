# PUSH Creative Director Agent — Build Spec v2

A workspace tool for PUSH Media's creative team to develop boosted Instagram post content for client brands (initially Sambucol Canada and Promensil Canada), with an elite creative director / copywriter AI agent as their counterpart.

This document is the source of truth for the v1 build. Read it fully before scaffolding.

**v2 changes from v1:** The agent now sees the brands' visual identity, not just reads about it. Reference post images are required, passed as vision inputs at generation time, and supplemented by a per-brand grid composite that captures the brand's overall visual rhythm. This is a meaningful quality upgrade — see Section 6 for details.

---

## 1. Product Thesis

**This is not a chatbot.** It is a creative workspace where AI is the engine, but the work is the hero. The operator never sits in front of a freeform chat box waiting to type the right thing. They move through purposeful, designed surfaces — selecting a pipeline, completing a structured brief, reviewing two beautifully rendered post mockups, deciding, and scheduling.

The chat element exists, but it is **bounded** — it appears only at the moment when conversation is the right interaction (the agent asking 1-2 clarifying questions). The rest of the experience is deliberate UI surfaces.

**Reference points for the feel:** Linear, Figma, Vercel v0, Cron, Things 3. Workspace-first. Considered. Premium. Editorial.

**Anti-references:** ChatGPT-style chat-with-input-at-bottom. Generic AI tool aesthetics. Out-of-the-box shadcn defaults. Purple gradients on white.

---

## 2. Goals & Success Metrics

**Primary goal:** Maximize **card acceptance rate** (the % of generated card pairs where the operator picks ✓ on at least one option).

**Secondary signal:** Track **how often accepted cards are edited before scheduling** (proxy for "true" quality vs. tolerance).

**Operator value:** Compress the time from creative brief → ready-to-design post from ~hours of back-and-forth to ~minutes of focused review.

**Brand value:** Every generated card respects brand voice, visual identity, and Health Canada compliance. Compliance failures are unacceptable.

---

## 3. Tech Stack

- **Framework:** Next.js 14+ (App Router), TypeScript
- **Styling:** Tailwind CSS, custom design tokens (do not rely on shadcn defaults for visual identity — restyle aggressively)
- **Components:** shadcn/ui as the primitive layer, heavily customized
- **Animation:** Framer Motion for all stage transitions and micro-interactions
- **AI:** Anthropic API, Claude Sonnet 4.5 (`claude-sonnet-4-5`)
  - All API calls go through Next.js API routes — never client-side
  - Use streaming for generation
  - Use tool use / structured output to enforce JSON card schema
  - **Use vision input for both pipelines** (reference post images + brand grid composite always; uploaded creative for Copywriting-Only pipeline)
- **AI SDK:** Vercel AI SDK (`@ai-sdk/anthropic`) for streaming and structured response handling
- **Database:** Supabase (Postgres) — no auth needed (open URL), but full database for state
- **Storage:** Supabase Storage for uploaded reference images, brand grid composites, and Copywriting-Only pipeline uploads
- **Image processing:** Sharp (npm package) for server-side generation of brand grid composites
- **Hosting:** Vercel, GitHub repo, push-to-deploy on `main`
- **Fonts:**
  - **UI/body:** Geist (Vercel's typeface)
  - **Editorial accent / display:** Fraunces (italic for emphasis, evokes editorial gravitas)
  - Do NOT use Inter, Roboto, or system fonts as primary

---

## 4. UX Architecture — The Stages

The app is modeled as a **state machine of stages**, not a conversation log. Each stage has its own designed surface. The chat element appears only in Stage 4.

### Stage 0 — App Shell

Persistent across all views:

- **Top bar** (or left sidebar — designer's choice): brand selector (Sambucol CA / Promensil CA), accent color shifts to match brand context
- **Primary nav:** New Session · Calendar · Library
- Subtle, never competes with the work surface

### Stage 1 — Pipeline Selection

When operator clicks "New Session":

- Two large, beautifully designed pipeline choice cards, side by side:
  - **Creative Ideation** — "I have a brief or theme. Help me develop the post."
  - **Copywriting Only** — "I have an existing creative. Write the caption."
- Click → smooth transition to Stage 2
- No chat present

### Stage 2 — Structured Intake (the Brief)

A focused, designed brief form. NOT a chat. Fields are rendered as a thoughtful single-page or sectioned form.

**Creative Ideation intake fields:**
- Campaign theme / month focus (text)
- Product focus (dropdown — populated per brand from Library)
- Specific moment or angle (text)
- Additional context (textarea)

**Copywriting Only intake fields:**
- Reference creative (image upload — required) → Supabase Storage
- Existing on-image headline (text)
- Existing on-image CTA (text)
- Campaign objective (text)
- Product focus (dropdown — populated per brand)
- Additional context (textarea)

**Below the form:**
- Primary button: "Continue" (advances to Stage 3 or 4 depending on agent's decision)
- Secondary button: "💭 What would you ask me?" — escape hatch that reveals 3-5 questions the agent considered asking, formatted thoughtfully. Operator can answer any/all and continue.

### Stage 3 — Clarifying Questions (conditional, may be skipped)

The agent reviews the intake server-side and decides:

- **Enough info?** → skip directly to Stage 4
- **1-2 critical gaps?** → enter Stage 3

Stage 3 is the **only place where chat lives.** It is a focused, bounded chat panel — not a sidebar with a perpetual input box. The agent streams 1-2 questions in. Operator answers in the chat. After answering, automatic advance to Stage 4.

The chat history from this stage remains visible via scrollback at later stages (record of decisions made), but the operator is never sitting in an open chat thread.

### Stage 4 — Generation (the loading hero)

Two skeleton card placeholders appear side by side. As the agent works, narrate progress *on the cards themselves*:

- "Reading Sambucol's voice..."
- "Studying 12 reference posts..."
- "Reviewing brand visual identity..."
- "Drafting option A..."

This is NOT a chat typing indicator. It is a designed loading state on the card surfaces. Use Framer Motion for the transitions between status messages.

When generation completes, the cards fade in their content with a staggered reveal.

### Stage 5 — The Two-Card Decision (the hero moment)

Two **stylized Instagram post mockups**, side by side on desktop, stacked on mobile.

**Each mockup card contains:**
- Square image area at top
  - **Creative Ideation pipeline:** placeholder/illustrative treatment with the on-image headline + CTA laid in (designed, not a real screenshot — stylized but recognizable as IG-flavored)
  - **Copywriting Only pipeline:** the actual uploaded reference image, with on-image copy NOT overlaid (since the original creative already has its own headline/CTA)
- Brand identifier strip (small profile circle + brand handle, IG-style)
- Caption copy below, formatted with line breaks like a real IG caption
- Hashtags rendered in IG-blue, lightly styled
- "Creative Brief" expandable section (only in Creative Ideation pipeline) showing the creative direction paragraph for the designer

**Below each card:**
- Big satisfying ✓ Accept button
- ✗ Reject button (smaller, secondary)
- Subtle "Refine" link (optional in v1 — can be cut if scope tightens)

**Styling:** "Stylized but recognizable" — clearly evokes Instagram's visual language (square aspect ratio, caption format, hashtag color, brand handle treatment) without being a literal screenshot reproduction. Designed, polished, premium.

### Stage 6 — Decision Handling

**On ✓ (Accept):**
- Inline reveal (NOT a modal — modals break flow): elegant date picker with optional time
- Operator picks date → "Schedule"
- Smooth transition: card animates into the calendar view, or operator gets a "Scheduled for [date]" confirmation with options to "View Calendar" or "Start New Session"

**On ✗ (Reject):**
- Inline reveal of reason chips (single-select):
  - Off voice
  - Boring / generic
  - Compliance concern
  - Doesn't fit campaign
  - Wrong format
  - Other → free text
- Once tagged, that card is logged as rejected

**If both cards are rejected:**
- Inline prompt: "Try again with feedback?"
- Small focused chat moment: operator types what didn't land (e.g., "too playful, the brand wants more authority here")
- Agent regenerates two new cards — return to Stage 4

### Stage 7 — Calendar

Standalone primary view, accessible from app shell nav.

- Month grid, editorial calendar feel (think Cron / Notion Calendar, not Google Calendar)
- Each scheduled post appears as a small tile showing the IG mockup preview + caption snippet
- Hover/click on tile → side drawer with full post detail (mockup, full caption, hashtags, creative direction if applicable, scheduled date, originating session link)
- Operator can reschedule or unschedule from the drawer
- Brand filter at top (when "All Brands" selected, color-coded tiles per brand)
- This view is also queried by the agent when generating — it pulls the last 2-4 weeks of scheduled posts as temporal context

### Stage 8 — Library (Admin)

Per-brand admin surface for the knowledge layer.

**Sections per brand:**
- **Brand Foundation** — markdown editor for the master brand doc (who the brand is, audience, positioning)
- **Voice & Tone** — markdown editor
- **Visual Identity** — markdown editor (NEW in v2). Captures the visual rules: typographic treatments, layout conventions, color usage, on-image copy positioning, photographic style. Makes visual logic legible to the agent in addition to inferring from images.
- **Products** — list editor (name, description, key claims) — populates the Product Focus dropdowns
- **Forbidden Claims** — structured list editor (each entry is a string + optional regex pattern). Critical for compliance.
- **Reference Posts** — full upload manager for the seed corpus of ~50 past posts per brand. Each post requires an image upload + on-image copy + caption + hashtags + optional notes. Includes a toggle to mark a post as a "Canonical Visual Example" (the curated subset of 12-15 sent to the agent every generation).
- **Brand Grid** — auto-generated 3x4 or 3x5 composite image showing the canonical examples as a single contact-sheet style image. Regenerates whenever the canonical set changes. Sent to the agent at generation time alongside individual examples.
- **Stats** — simple dashboard: acceptance rate over time, per pipeline; count of approved posts; most-cited rejection reasons; trendline of acceptance rate week over week

This is where Owen will seed the brand data after the app is scaffolded. The intake of brand docs and reference posts is a manual seeding step — not a v1 automated import.

---

## 5. Database Schema (Supabase)

```sql
-- Brands
create table brands (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,           -- 'sambucol-ca', 'promensil-ca'
  name text not null,                  -- 'Sambucol Canada'
  accent_color text not null,          -- hex, used for UI theming
  ig_handle text,                      -- '@sambucolcanada' for mockup display
  grid_composite_url text,             -- Supabase Storage URL for the auto-generated brand grid image
  grid_composite_updated_at timestamptz,
  created_at timestamptz default now()
);

-- Brand knowledge documents (typed)
create table brand_knowledge (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid references brands(id) on delete cascade,
  doc_type text not null,              -- 'foundation' | 'voice' | 'audience' | 'visual_identity'
  content text not null,               -- markdown
  updated_at timestamptz default now()
);

-- Products per brand (populates Product Focus dropdown)
create table products (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid references brands(id) on delete cascade,
  name text not null,
  description text,
  key_claims text                      -- markdown list of approved claims
);

-- Forbidden claims (compliance hard-block list)
create table forbidden_claims (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid references brands(id) on delete cascade,
  phrase text not null,                -- the forbidden phrase
  pattern text,                        -- optional regex
  reason text                          -- explanation for ops/agent context
);

-- Reference posts (seeded ~50 per brand, also growing as approved posts)
create table reference_posts (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid references brands(id) on delete cascade,
  source text not null,                -- 'seeded' | 'approved'
  reference_image_url text not null,   -- REQUIRED in v2 — Supabase Storage URL
  on_image_headline text,
  on_image_cta text,
  caption text not null,
  hashtags text[] not null,
  creative_direction text,
  notes text,                          -- e.g., "high-performing"
  is_canonical_example boolean default false,  -- the curated 12-15 sent to the agent
  created_at timestamptz default now()
);

-- Sessions (one per post the operator works on)
create table sessions (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid references brands(id) on delete cascade,
  pipeline text not null,              -- 'ideation' | 'copywriting'
  stage text not null,                 -- 'intake' | 'clarifying' | 'generating' | 'reviewing' | 'decided' | 'scheduled'
  intake_data jsonb not null,          -- the structured brief fields
  reference_image_url text,            -- copywriting pipeline only — operator upload
  clarifying_chat jsonb,               -- array of {role, content} if Stage 3 happened
  generated_cards jsonb,               -- the two generated cards as JSON
  decision text,                       -- 'card_a' | 'card_b' | 'both_rejected'
  rejection_reasons jsonb,             -- per-card reasons if rejected
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- Approved posts (the calendar)
create table approved_posts (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid references brands(id) on delete cascade,
  session_id uuid references sessions(id),
  card_data jsonb not null,            -- the accepted card content
  reference_image_url text,            -- if from copywriting pipeline
  scheduled_for date not null,
  scheduled_time time,                 -- optional
  created_at timestamptz default now()
);

-- Card decisions log (granular training signal)
create table card_decisions (
  id uuid primary key default gen_random_uuid(),
  session_id uuid references sessions(id) on delete cascade,
  brand_id uuid references brands(id),
  pipeline text not null,
  card_position text not null,         -- 'a' | 'b'
  card_content jsonb not null,
  decision text not null,              -- 'accepted' | 'rejected'
  rejection_reason text,
  created_at timestamptz default now()
);
```

**Indexes:** add indexes on `brand_id` for all child tables, `scheduled_for` on `approved_posts`, and `is_canonical_example` on `reference_posts`.

---

## 6. The Generation Layer

### System Prompt Architecture

For every generation, the system prompt is assembled server-side with these sections in order:

1. **Role & Mission** (static): "You are an elite creative director and senior copywriter for [Brand Name]. Your mission is to produce two distinct, brand-perfect Instagram post options that the creative team will choose between. You see and study the brand's visual identity as carefully as you read its voice — the words and the visuals are inseparable."
2. **Brand Foundation** (from `brand_knowledge` where `doc_type = 'foundation'`)
3. **Voice & Tone** (from `brand_knowledge` where `doc_type = 'voice'`)
4. **Audience** (from `brand_knowledge` where `doc_type = 'audience'`)
5. **Visual Identity** (from `brand_knowledge` where `doc_type = 'visual_identity'`) — explicit verbal description of the brand's visual rules, paired with the visual inputs below
6. **Product Knowledge** (the selected product's full record from `products`)
7. **COMPLIANCE — DO NOT SAY** (the full `forbidden_claims` list for the brand, formatted prominently with strong language)
8. **Reference Set (verbal)** — the brand's full ~50 reference posts in text form (copy + hashtags + notes), formatted as numbered examples
9. **Recent Accepted Cards** — last 10 from `card_decisions` where `decision = 'accepted'` (positive signal)
10. **Recent Rejected Cards with Reasons** — last 10 from `card_decisions` where `decision = 'rejected'` (negative signal)
11. **Recent Calendar Context** — the last 2-4 weeks of scheduled posts for this brand (so the agent doesn't repeat themes)
12. **Pipeline-Specific Instructions:**
    - **Ideation:** "Generate two distinct creative directions for this post. Each must include creative_direction, on_image (headline + cta), caption, and hashtags. The two options should differ on a meaningful axis (e.g., emotional tone, angle of approach) — not just be two near-identical drafts. Your creative_direction must reference how this post should look visually, drawing from the brand's established visual identity shown in the reference images."
    - **Copywriting:** "An existing creative is attached as the first vision input. Study it carefully. Your job is to write the caption + hashtags that bring this post to life — relevant to the visual, the headline, and the CTA already on the post. Do NOT invent new on-image copy. Generate two distinct caption directions."
13. **Output Format**: structured JSON, enforced via tool use (see schema below)

### Vision Inputs (sent with every generation)

Every API request to Claude includes the following vision inputs in addition to the text system prompt:

**For both pipelines:**
1. **Brand Grid Composite** (1 image) — the auto-generated 3x4 or 3x5 contact-sheet image showing the canonical examples as a unified grid. This gives the agent the *gestalt* of the brand's visual rhythm — how the posts feel as a body of work, not just individually.
2. **Canonical Reference Posts** (12-15 images) — the individual canonical example posts, each as its own vision input. These give the agent the *granular detail* of how individual posts are constructed.

**For Copywriting-Only pipeline only:**
3. **Operator's Uploaded Creative** (1 image, sent first in the vision array) — the actual creative the agent is writing the caption for. The system prompt explicitly identifies this as "the creative you are writing for" so the agent doesn't confuse it with reference examples.

### Brand Grid Composite Generation

When the canonical example set changes (operator toggles `is_canonical_example` on/off in the Library), regenerate the grid composite server-side:

- Use Sharp (Node image processing library) to compose the canonical example images into a single 3x4 or 3x5 grid (depending on count: 12 = 3x4, 15 = 3x5)
- Each cell is a square crop of the source image, scaled uniformly
- Output as a single image (e.g., 1200×1600px), uploaded to Supabase Storage
- Update `brands.grid_composite_url` and `brands.grid_composite_updated_at`
- This is a backgrounded job, not blocking — operator can continue using the Library while it regenerates

### Output Schema (enforced via Anthropic tool use)

```json
{
  "cards": [
    {
      "creative_direction": "string (required for ideation, omit for copywriting). Should reference visual style explicitly.",
      "on_image": {
        "headline": "string (required for ideation, omit for copywriting)",
        "cta": "string (required for ideation, omit for copywriting)"
      },
      "caption": "string (required, IG-formatted with line breaks)",
      "hashtags": ["array", "of", "strings", "without", "the hash symbol"],
      "rationale": "string — internal note: why this direction. Shown to operator on hover for transparency."
    }
  ]
}
```

### Compliance Double-Check

After generation, before showing cards to the operator, run a **post-generation compliance check**:

1. For each card, scan all text fields (`creative_direction`, `headline`, `cta`, `caption`, `hashtags`) against the brand's `forbidden_claims` list (string match + regex if `pattern` is set).
2. If any forbidden claim is detected:
   - Do NOT show that card
   - Log the violation
   - Either: regenerate that single card (preferred) or show a single-card result with a note
3. This is belt-and-suspenders — the system prompt also instructs the agent to avoid these phrases, but the post-check is the safety net.

### Token Budget (informational)

Approximate per-request usage:
- Text system prompt: ~25-30K tokens
- Brand grid composite (1 image): ~1,500-2,000 tokens
- Canonical reference posts (12-15 images): ~20-30K tokens
- Uploaded creative (Copywriting pipeline only): ~1,500-2,000 tokens
- **Total: ~50-65K tokens per request** — well within Sonnet 4.5's 200K window
- **Cost per generation: ~$0.15-0.30** — negligible at v1 volume (~16 generations/month)

---

## 7. UI Design Principles

### Aesthetic Direction

**Editorial minimalism.** Think a modern magazine art director designed an internal tool. Generous whitespace. Strong typographic hierarchy. Restrained color palette with one or two sharp accents. Considered motion. Every surface should feel intentional.

**Default theme:** Dark mode primary. Background near-black (`#0a0a0a` or similar), with subtle elevation through soft gradients and tasteful borders. Light mode optional in v1 (preferred: ship dark-only and add light later).

### Typography

- **Display / headlines / accents:** Fraunces (italic for emphasis)
- **UI / body / inputs:** Geist
- **Generous letter-spacing on headers, tight on body**
- Use type size and weight to create hierarchy — not boxes and dividers

### Color

- Per-brand accent color (Sambucol = deep berry/purple, Promensil = warm coral/pink) — defined in `brands.accent_color`
- The accent appears in: brand selector, primary buttons, calendar tiles for that brand, subtle highlights
- Otherwise, the palette is restrained: near-black background, off-white text, neutral grays for secondary surfaces
- No purple-on-white gradients. No generic AI tool aesthetics.

### Motion

- **Stage transitions:** smooth fade + slight slide (Framer Motion)
- **Card reveals (Stage 5):** staggered fade-in with subtle scale (the two cards arrive 100ms apart)
- **Loading state (Stage 4):** the status messages on each card cross-fade as they update
- **Decision interactions:** ✓ button gives a satisfying micro-animation on click (scale pulse + checkmark flourish); ✗ slides reveal the reason chips
- **Page-level transitions:** present, but never distracting. Sub-300ms.

### Components — Inventory

- App shell (top nav with brand selector, primary nav)
- Pipeline picker (two large choice cards)
- Brief intake form (Creative Ideation variant)
- Brief intake form (Copywriting Only variant — with image upload)
- Clarifying chat panel (focused, bounded)
- Generation loading state (skeleton cards with narrated status)
- IG post mockup card (used in Stage 5 AND in Calendar tiles — same component, different sizes)
- Decision UI (✓/✗ buttons + inline reason chips + inline date picker)
- Calendar month grid
- Calendar post detail drawer
- Library admin views (brand knowledge including visual identity, products, claims, reference posts with image uploads, brand grid preview, stats)
- Reference post upload card (image + copy fields + canonical toggle)
- Brand grid composite preview (regenerates visibly when canonical set changes)
- Empty states (no posts yet, no sessions yet, etc.)
- Toast notifications (subtle, top-right)

### Empty States

Empty states are designed moments, not afterthoughts. Examples:
- New brand workspace, no posts: "[Brand] Canada · Ready when you are" + subtle "Start a session" CTA
- Empty calendar: a faded calendar grid with a single illustrative element

---

## 8. Build Sequence (8 weeks)

### Week 1 — Foundation
- Repo, Vercel deploy, Supabase project, environment setup
- App shell with Stage 0 nav (brand selector + nav stub pages)
- Database migrations for all tables (including v2 visual fields)
- Library admin shell (empty CRUD scaffolds for brand knowledge, products, claims, reference posts)
- Supabase Storage buckets configured (reference-images, brand-grids, session-uploads)
- Manually seed Sambucol CA brand record + Promensil CA brand record

### Week 2 — Library + Seeding
- Build full Library admin UI for all brand knowledge types (including new Visual Identity doc type)
- Build forbidden claims editor with both string + regex support
- Build reference posts uploader with **image upload required** + canonical example toggle
- Build brand grid composite generation (Sharp pipeline, server-side, regenerates on canonical changes)
- Brand grid preview surface in Library
- **Seeding work begins here** — Owen pastes in brand foundation, voice, visual identity, products, claims, and uploads 50 reference posts (image + copy) per brand, marking 12-15 as canonical
- Stats dashboard placeholder (no data yet)

### Week 3 — Copywriting-Only Pipeline (end-to-end, ugly)
- Pipeline picker UI (Stage 1)
- Copywriting intake form (Stage 2) with image upload to Supabase Storage
- Server-side: assemble system prompt, build vision input array (uploaded creative + brand grid + canonical refs), call Claude with tool use schema
- Compliance post-check
- Render two cards (Stage 5) — basic layout, polish comes later
- ✓/✗ decision logging
- Scheduling → write to `approved_posts`
- **Goal: working core loop with full visual context, not yet polished**

### Week 4 — Creative Ideation Pipeline + Polish Pass 1
- Creative Ideation intake form (Stage 2)
- Clarifying questions logic (server-side decision: enough info or ask?)
- Stage 3 chat panel
- "What would you ask me?" escape hatch
- Vision input array for Ideation pipeline (brand grid + canonical refs, no operator upload)
- Polish pass on the two-card render — start making it feel premium
- IG mockup styling for Creative Ideation cards (designed treatment, not real image)

### Week 5 — Calendar + Polish Pass 2
- Calendar month grid view (Stage 7)
- Post detail drawer
- Reschedule / unschedule
- Calendar feeds back into agent's prompt context (recent posts)
- Polish pass on app shell, navigation, transitions

### Week 6 — Decision UX + Polish Pass 3
- Reason chip picker for rejections
- Inline date picker for accepted cards
- Both-rejected → feedback → regenerate flow
- Loading state design (narrated card status, including new "Reviewing brand visual identity..." beat)
- Stage transitions with Framer Motion
- Empty states designed and implemented

### Week 7 — Stats, Refine, Internal Alpha
- Stats dashboard real implementation (acceptance rate trends, rejection reason counts)
- Internal alpha with PUSH creative team
- Bug bash, real-world feedback collection

### Week 8 — Iteration + Launch
- Address alpha feedback
- Final polish pass (typography, spacing, motion)
- Production launch

---

## 9. Explicit "Not in v1" Boundaries

To prevent scope creep — these are deliberately deferred:

- ❌ Authentication / login (open URL is fine for v1; PUSH-internal trust)
- ❌ Multi-user collaboration, comments, mentions
- ❌ Vector database / RAG (stuffed-context with vision is sufficient at this scale)
- ❌ Smart per-brief reference selection (canonical set is curated once; smart selection is post-v1)
- ❌ Fine-tuning a custom model (reference set feedback loop is the v1 mechanism)
- ❌ Other social platforms (TikTok, FB, LinkedIn) — IG only
- ❌ Other post formats (carousels, reels, stories) — static IG only
- ❌ Auto-publishing to Instagram (manual handoff to designer/scheduler)
- ❌ Image generation (the agent writes copy and creative direction; humans/designers create the visuals)
- ❌ Client-facing review mode (PUSH-internal only)
- ❌ A/B testing of generated cards in the wild (only operator-facing accept/reject in v1)
- ❌ Multi-brand views beyond Sambucol + Promensil (architecture supports more, but only seed these two in v1)
- ❌ Mobile-optimized experience (responsive is fine; dedicated mobile design later)
- ❌ Light mode (dark mode primary; light mode is post-v1)
- ❌ "Refine this card" inline edit (defer if scope tightens — regeneration flow covers it)

---

## 10. Operating Principles for the Build

- **Polish-after-function, not polish-instead-of-function.** Get each pipeline working ugly first, then polish. Do not spend Week 1 perfecting the pipeline picker.
- **The compliance layer is non-negotiable.** Manually verify every forbidden claim is caught before going live with each brand.
- **Vision inputs are non-negotiable.** Do not ship a generation pipeline that doesn't include the brand grid + canonical references. The agent must see the brand to write for the brand.
- **Streaming is the default.** Any time the agent is generating, the operator sees progress.
- **The chat is bounded, not pervasive.** If you find yourself building a chat input box anywhere outside Stage 3 or the both-rejected feedback moment, stop and reconsider.
- **The two-card moment is the hero.** It deserves disproportionate design attention.
- **No generic AI aesthetics.** No purple gradients, no Inter, no out-of-the-box shadcn looks.
- **Use Anthropic tool use for structured output.** Do not parse free-text JSON from the model — enforce the schema.
- **All Anthropic API calls are server-side.** Never expose the API key to the client.
