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
