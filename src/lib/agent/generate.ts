import 'server-only';
import { generateObject } from 'ai';
import { GENERATION_MAX_TOKENS, model } from './model';
import { assembleContext, buildSystemPrompt, type PerCardRegenContext } from './system-prompt';
import { buildUserContent } from './vision-inputs';
import {
  copywritingOutputSchema,
  ideationOutputSchema,
  type CopywritingOutput,
  type IdeationOutput,
} from './schemas';
import { scanCard } from './compliance';
import type {
  ForbiddenClaim,
  GeneratedCard,
  IntakeData,
  Pipeline,
  Session,
} from '@/lib/supabase/types';

export type GenerationResult = {
  cards: GeneratedCard[];
  // True when at least one card retained a compliance violation even after retry.
  unresolvedComplianceViolations: boolean;
};

export async function generateCards({
  brandId,
  pipeline,
  intake,
  uploadedCreativeUrl,
  clarifyingChat,
  regenFeedback,
  perCardRegen,
}: {
  brandId: string;
  pipeline: Pipeline;
  intake: IntakeData;
  uploadedCreativeUrl: string | null;
  clarifyingChat?: Session['clarifying_chat'];
  regenFeedback?: string | null;
  perCardRegen?: PerCardRegenContext | null;
}): Promise<GenerationResult> {
  const ctx = await assembleContext(brandId, intake);
  const userContent = buildUserContent(pipeline, ctx, uploadedCreativeUrl);

  const initial = await callModel(
    pipeline,
    ctx,
    intake,
    userContent,
    undefined,
    clarifyingChat,
    regenFeedback,
    perCardRegen,
  );
  const initialCards = initial.map((card, i) => toGeneratedCard(card, i));
  const initialScan = initialCards.map((card) => scanCard(card, ctx.forbidden));

  if (initialScan.every((s) => s.violations.length === 0)) {
    return { cards: initialCards, unresolvedComplianceViolations: false };
  }

  // One retry pass with explicit violation context.
  const allViolations = Array.from(
    new Set(initialScan.flatMap((s) => s.violations)),
  );
  const retried = await callModel(
    pipeline,
    ctx,
    intake,
    userContent,
    allViolations,
    clarifyingChat,
    regenFeedback,
    perCardRegen,
  );
  const retriedCards = retried.map((card, i) => toGeneratedCard(card, i));
  const retryScan = retriedCards.map((card) => scanCard(card, ctx.forbidden));
  const stillViolating = retryScan.some((s) => s.violations.length > 0);

  return {
    cards: retriedCards.map((card, i) => ({
      ...card,
      compliance_violations: retryScan[i].violations,
    })),
    unresolvedComplianceViolations: stillViolating,
  };
}

async function callModel(
  pipeline: Pipeline,
  ctx: Awaited<ReturnType<typeof assembleContext>>,
  intake: IntakeData,
  userContent: ReturnType<typeof buildUserContent>,
  retryViolations?: string[],
  clarifyingChat?: Session['clarifying_chat'],
  regenFeedback?: string | null,
  perCardRegen?: PerCardRegenContext | null,
): Promise<RawCard[]> {
  const system = buildSystemPrompt(
    pipeline,
    ctx,
    intake,
    retryViolations,
    clarifyingChat,
    regenFeedback ?? null,
    perCardRegen ?? null,
  );
  const schema =
    pipeline === 'copywriting' ? copywritingOutputSchema : ideationOutputSchema;

  const { object } = await generateObject({
    model,
    schema,
    system,
    messages: [{ role: 'user', content: userContent }],
    maxTokens: GENERATION_MAX_TOKENS,
  });

  if (pipeline === 'copywriting') {
    const out = object as CopywritingOutput;
    return out.cards.map((c) => ({
      caption: c.caption,
      hashtags: c.hashtags,
      rationale: c.rationale,
    }));
  }
  const out = object as IdeationOutput;
  return out.cards.map((c) => ({
    caption: c.caption,
    hashtags: c.hashtags,
    rationale: c.rationale,
    creative_direction: c.creative_direction,
    on_image: c.on_image,
  }));
}

type RawCard = {
  caption: string;
  hashtags: string[];
  rationale: string;
  creative_direction?: string;
  on_image?: { headline: string; cta: string };
};

function toGeneratedCard(card: RawCard, index = 0): GeneratedCard {
  return {
    position: index === 0 ? 'a' : 'b',
    caption: card.caption,
    hashtags: card.hashtags.map((h) => h.replace(/^#/, '')),
    rationale: card.rationale,
    creative_direction: card.creative_direction ?? null,
    on_image: card.on_image ?? null,
  };
}

// Re-export for callers that need to know whether to surface a compliance UI.
export type { ForbiddenClaim };
