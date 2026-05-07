import 'server-only';
import { generateObject } from 'ai';
import { z } from 'zod';
import { model } from './model';
import { assembleContext } from './system-prompt';
import type { IntakeData, Pipeline } from '@/lib/supabase/types';

const decisionSchema = z.object({
  needs_clarification: z
    .boolean()
    .describe(
      'True only if there are genuine, critical gaps in the brief that would block producing brand-faithful work. Otherwise false.',
    ),
  questions: z
    .array(z.string().min(1))
    .max(2)
    .describe(
      'If needs_clarification is true: 1-2 sharp, single-purpose questions. Each question is one sentence. Empty array if no clarification needed.',
    ),
});

const previewSchema = z.object({
  questions: z
    .array(z.string().min(1))
    .min(3)
    .max(5)
    .describe(
      '3-5 questions you would consider asking based on this brief — sharp, specific, brand-aware. Operator may answer any/all.',
    ),
});

export type ClarifyDecision = {
  needsClarification: boolean;
  questions: string[];
};

/**
 * Used after intake submit. The agent reads the brief and decides:
 * enough info → empty questions; 1-2 critical gaps → up to 2 questions.
 */
export async function decideClarification(
  brandId: string,
  pipeline: Pipeline,
  intake: IntakeData,
): Promise<ClarifyDecision> {
  const ctx = await assembleContext(brandId, intake);
  const system = buildClarifyDecisionPrompt(ctx.brand.name, ctx.knowledge.voice, pipeline);
  const userText = formatIntakeForReview(pipeline, intake);

  const { object } = await generateObject({
    model,
    schema: decisionSchema,
    system,
    prompt: userText,
    maxTokens: 600,
  });

  return {
    needsClarification: object.needs_clarification && object.questions.length > 0,
    questions: object.questions,
  };
}

/**
 * Used by the Stage 2 "What would you ask me?" escape hatch. The agent
 * returns 3-5 candidate questions based on partial intake. Operator may
 * answer some or all and submit; answers are appended to the brief.
 */
export async function previewQuestions(
  brandId: string,
  pipeline: Pipeline,
  intake: IntakeData,
): Promise<string[]> {
  const ctx = await assembleContext(brandId, intake);
  const system = buildPreviewPrompt(ctx.brand.name, ctx.knowledge.voice, pipeline);
  const userText = formatIntakeForReview(pipeline, intake);

  const { object } = await generateObject({
    model,
    schema: previewSchema,
    system,
    prompt: userText,
    maxTokens: 800,
  });

  return object.questions;
}

function buildClarifyDecisionPrompt(
  brandName: string,
  voice: string | null,
  pipeline: Pipeline,
): string {
  return `You are an elite creative director reviewing a brief for ${brandName}. Decide whether you have enough to produce two brand-faithful Instagram post directions, or whether 1-2 sharp clarifications would meaningfully improve the work.

${voice ? `Voice & tone reference:\n${voice}\n` : ''}
Pipeline: ${pipeline === 'copywriting' ? 'copywriting only — operator has uploaded a creative; you write the caption.' : 'creative ideation — you originate both the visual direction and the copy.'}

Default to needs_clarification=false. Only flag true when missing context would force you to guess at something brand-critical (audience, angle, intent). Cosmetic gaps don't count. Be honest — most briefs are workable as-is.

Output via the structured tool.`;
}

function buildPreviewPrompt(
  brandName: string,
  voice: string | null,
  pipeline: Pipeline,
): string {
  return `You are an elite creative director reviewing a brief for ${brandName}. The operator has clicked "What would you ask me?" — surface 3-5 questions you might genuinely consider asking before drafting.

${voice ? `Voice & tone reference:\n${voice}\n` : ''}
Pipeline: ${pipeline === 'copywriting' ? 'copywriting only.' : 'creative ideation.'}

The questions should be sharp, single-purpose, and brand-aware. Skip generic questions. The operator may answer any subset.

Output via the structured tool.`;
}

function formatIntakeForReview(pipeline: Pipeline, intake: IntakeData): string {
  if (pipeline === 'copywriting') {
    return `Brief (copywriting):
- On-image headline: ${intake.on_image_headline ?? '(none provided)'}
- On-image CTA: ${intake.on_image_cta ?? '(none provided)'}
- Campaign objective: ${intake.campaign_objective ?? '(none provided)'}
- Additional context: ${intake.additional_context ?? '(none provided)'}`;
  }
  return `Brief (ideation):
- Campaign theme / month focus: ${intake.campaign_theme ?? '(none provided)'}
- Specific moment or angle: ${intake.specific_moment ?? '(none provided)'}
- Additional context: ${intake.additional_context ?? '(none provided)'}`;
}
