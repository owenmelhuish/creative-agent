import 'server-only';
import type { Pipeline } from '@/lib/supabase/types';
import type { AssembledContext } from './system-prompt';

type ImageContent = { type: 'image'; image: URL };
type TextContent = { type: 'text'; text: string };
type UserContent = TextContent | ImageContent;

/**
 * Build the user-message content array per SPEC-2.md §6.
 *
 * Copywriting pipeline:
 *   1. Operator's uploaded creative (FIRST, with explicit identifying caption)
 *   2. Brand grid composite (if present)
 *   3. 12-15 canonical reference posts
 *
 * Ideation pipeline (Week 4):
 *   1. Brand grid composite
 *   2. 12-15 canonical reference posts
 *
 * The text labels between images orient the model — the spec is explicit
 * that the agent must not confuse the operator's creative with a reference.
 */
export function buildUserContent(
  pipeline: Pipeline,
  ctx: AssembledContext,
  uploadedCreativeUrl: string | null,
): UserContent[] {
  const content: UserContent[] = [];

  if (pipeline === 'copywriting') {
    if (!uploadedCreativeUrl) {
      throw new Error('Copywriting pipeline requires an uploaded creative');
    }
    content.push({
      type: 'text',
      text: '[The creative you are writing the caption for — this is the post that will go live, not a reference example]',
    });
    content.push({ type: 'image', image: new URL(uploadedCreativeUrl) });
  }

  if (ctx.brand.grid_composite_url) {
    content.push({
      type: 'text',
      text: `[Brand grid composite — a single contact-sheet image showing ${ctx.canonicalReferences.length} canonical past posts as a unified grid. This conveys the gestalt of the brand's visual rhythm.]`,
    });
    content.push({
      type: 'image',
      image: new URL(ctx.brand.grid_composite_url),
    });
  }

  if (ctx.canonicalReferences.length > 0) {
    content.push({
      type: 'text',
      text: `[Canonical reference posts — ${ctx.canonicalReferences.length} individual past posts the brand considers canonical. Study how they're constructed.]`,
    });
    for (const ref of ctx.canonicalReferences) {
      content.push({ type: 'image', image: new URL(ref.reference_image_url) });
    }
  }

  // Operator-flagged "lean into these" picks — appended only when they
  // aren't already in the canonical set (no duplicate vision input).
  const canonicalIds = new Set(ctx.canonicalReferences.map((r) => r.id));
  const extraPicks = ctx.pickedReferences.filter((r) => !canonicalIds.has(r.id));
  if (extraPicks.length > 0) {
    content.push({
      type: 'text',
      text: `[Operator-flagged "lean into these" references — ${extraPicks.length} past posts the operator explicitly wants this generation to channel.]`,
    });
    for (const ref of extraPicks) {
      content.push({ type: 'image', image: new URL(ref.reference_image_url) });
    }
  }

  // Closing instruction — keeps the user message a non-empty mixed payload
  // even when references haven't been seeded yet.
  content.push({
    type: 'text',
    text:
      pipeline === 'copywriting'
        ? 'Write the two caption directions now via the structured tool.'
        : 'Produce the two creative directions now via the structured tool.',
  });

  return content;
}
