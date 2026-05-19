import { z } from 'zod';

/**
 * Output schemas enforced via Anthropic tool use (Vercel AI SDK
 * `generateObject` for structured output). Per SPEC-2.md §6 — exactly two
 * cards per generation, distinct on a meaningful axis.
 */

export const copywritingCardSchema = z.object({
  caption: z.string().min(1).describe(
    'Instagram caption with natural line breaks. Reads like a real IG post — voice-perfect, on brand, never alarmist or clinical.',
  ),
  hashtags: z
    .array(z.string().min(1))
    .min(3)
    .max(15)
    .describe('Hashtags WITHOUT the # symbol. 3-15 items. Mix evergreen + campaign-relevant.'),
  rationale: z
    .string()
    .min(1)
    .describe(
      'One short sentence on why this direction. Internal note for the operator on hover. Never repeats the caption back; explains the angle.',
    ),
});

export const copywritingOutputSchema = z.object({
  cards: z
    .array(copywritingCardSchema)
    .length(2)
    .describe('Exactly two distinct caption directions for the same creative.'),
});

export type CopywritingCard = z.infer<typeof copywritingCardSchema>;
export type CopywritingOutput = z.infer<typeof copywritingOutputSchema>;

// Ideation schemas land in Week 4 — exposing the shape now so prompt assembly
// can reference both pipelines uniformly.
export const ideationCardSchema = z.object({
  creative_direction: z
    .string()
    .min(1)
    .describe(
      'A paragraph for the designer. Visual direction — how the post should look — explicitly grounded in the brand visual identity shown in the references.',
    ),
  on_image: z.object({
    headline: z.string().min(1),
    cta: z.string().min(1),
  }),
  caption: z.string().min(1),
  hashtags: z.array(z.string().min(1)).min(3).max(15),
  rationale: z.string().min(1),
});

export const ideationOutputSchema = z.object({
  cards: z.array(ideationCardSchema).length(2),
});

export type IdeationCard = z.infer<typeof ideationCardSchema>;
export type IdeationOutput = z.infer<typeof ideationOutputSchema>;

/**
 * Phase C — calendar-first ideation. The agent drafts a strategic brief
 * from a target date + brand context (text only — visual context is layered
 * on later in the generation step, no need to pay for vision here).
 */
export const draftBriefSchema = z.object({
  message: z
    .string()
    .min(1)
    .describe(
      "Your message to the operator. 1-3 sentences, conversational not formal. Acknowledge the date and any brand context that informs your read, propose a direction, invite pushback. Don't restate the structured draft fields verbatim.",
    ),
  draft: z.object({
    campaign_theme: z
      .string()
      .describe(
        'Campaign theme or month focus. e.g. "Father\'s Day immune-support routine", "Back-to-school kids\' immunity"',
      ),
    specific_moment: z
      .string()
      .describe(
        'The specific moment, insight, or hook this post anchors on. e.g. "Dads taking on the family\'s wellness routine for the first time"',
      ),
    tone_notes: z
      .string()
      .describe(
        'Tone notes for this single post — overrides default voice where relevant. Empty string ("") if the default brand voice fits without adjustment.',
      ),
    additional_context: z
      .string()
      .describe(
        'Strategic notes for the operator on why this direction works for this date — seasonality, recent posting cadence, audience moment.',
      ),
  }),
});

export type DraftBriefOutput = z.infer<typeof draftBriefSchema>;
