import 'server-only';
import { getServiceSupabase } from '@/lib/supabase/server';
import type {
  Brand,
  ForbiddenClaim,
  IntakeData,
  Pipeline,
  Product,
  ReferencePost,
  Session,
} from '@/lib/supabase/types';

const RECENT_DECISIONS_LIMIT = 10;
const RECENT_CALENDAR_WEEKS = 4;
const REFERENCE_VERBAL_LIMIT = 50;

export type AssembledContext = {
  brand: Brand;
  product: Product | null;
  knowledge: {
    foundation: string | null;
    voice: string | null;
    audience: string | null;
    visual_identity: string | null;
  };
  forbidden: ForbiddenClaim[];
  references: ReferencePost[];
  canonicalReferences: ReferencePost[];
  /** References the operator explicitly flagged ("lean into these") — Phase B. */
  pickedReferences: ReferencePost[];
  recentAccepted: AcceptedDecisionRow[];
  recentRejected: RejectedDecisionRow[];
  recentCalendar: CalendarRow[];
};

type AcceptedDecisionRow = {
  card_content: { caption?: string; hashtags?: string[]; rationale?: string } | unknown;
  created_at: string;
};

type RejectedDecisionRow = AcceptedDecisionRow & {
  rejection_reason: string | null;
};

type CalendarRow = {
  scheduled_for: string;
  card_data: { caption?: string } | unknown;
};

export async function assembleContext(
  brandId: string,
  intake: IntakeData,
): Promise<AssembledContext> {
  const supabase = getServiceSupabase();

  const [
    brandRes,
    knowledgeRes,
    productRes,
    forbiddenRes,
    referencesRes,
    acceptedRes,
    rejectedRes,
    calendarRes,
  ] = await Promise.all([
    supabase.from('brands').select('*').eq('id', brandId).single(),
    supabase.from('brand_knowledge').select('*').eq('brand_id', brandId),
    intake.product_id
      ? supabase.from('products').select('*').eq('id', intake.product_id).single()
      : Promise.resolve({ data: null, error: null }),
    supabase.from('forbidden_claims').select('*').eq('brand_id', brandId),
    supabase
      .from('reference_posts')
      .select('*')
      .eq('brand_id', brandId)
      .order('created_at', { ascending: false })
      .limit(REFERENCE_VERBAL_LIMIT),
    supabase
      .from('card_decisions')
      .select('card_content, created_at')
      .eq('brand_id', brandId)
      .eq('decision', 'accepted')
      .order('created_at', { ascending: false })
      .limit(RECENT_DECISIONS_LIMIT),
    supabase
      .from('card_decisions')
      .select('card_content, rejection_reason, created_at')
      .eq('brand_id', brandId)
      .eq('decision', 'rejected')
      .order('created_at', { ascending: false })
      .limit(RECENT_DECISIONS_LIMIT),
    supabase
      .from('approved_posts')
      .select('scheduled_for, card_data')
      .eq('brand_id', brandId)
      .gte(
        'scheduled_for',
        new Date(Date.now() - RECENT_CALENDAR_WEEKS * 7 * 86_400_000)
          .toISOString()
          .slice(0, 10),
      )
      .order('scheduled_for', { ascending: false }),
  ]);

  if (brandRes.error || !brandRes.data) {
    throw brandRes.error ?? new Error(`Brand not found: ${brandId}`);
  }

  const knowledgeRows = knowledgeRes.data ?? [];
  const knowledge = {
    foundation: pickDoc(knowledgeRows, 'foundation'),
    voice: pickDoc(knowledgeRows, 'voice'),
    audience: pickDoc(knowledgeRows, 'audience'),
    visual_identity: pickDoc(knowledgeRows, 'visual_identity'),
  };

  const references = referencesRes.data ?? [];
  const canonicalReferences = references.filter((r) => r.is_canonical_example);

  const pickedIds = intake.lean_into_reference_ids ?? [];
  const pickedReferences: ReferencePost[] =
    pickedIds.length > 0
      ? (
          await supabase
            .from('reference_posts')
            .select('*')
            .eq('brand_id', brandId)
            .in('id', pickedIds)
        ).data ?? []
      : [];

  return {
    brand: brandRes.data,
    product: (productRes.data as Product | null) ?? null,
    knowledge,
    forbidden: forbiddenRes.data ?? [],
    references,
    canonicalReferences,
    pickedReferences,
    recentAccepted: (acceptedRes.data ?? []) as AcceptedDecisionRow[],
    recentRejected: (rejectedRes.data ?? []) as RejectedDecisionRow[],
    recentCalendar: (calendarRes.data ?? []) as CalendarRow[],
  };
}

function pickDoc(
  rows: Array<{ doc_type: string; content: string }>,
  type: string,
): string | null {
  const match = rows.find((r) => r.doc_type === type);
  return match ? match.content : null;
}

export type PerCardRegenContext = {
  position: 'a' | 'b';
  previousCard: { caption: string; rationale?: string | null };
  feedback: string;
};

/**
 * Build the system prompt per SPEC-2.md §6. Section ordering preserved
 * verbatim. Empty sections render as "(not yet provided)" so the prompt
 * remains coherent during early seeding.
 */
export function buildSystemPrompt(
  pipeline: Pipeline,
  ctx: AssembledContext,
  intake: IntakeData,
  retryViolations?: string[],
  clarifyingChat?: Session['clarifying_chat'],
  regenFeedback?: string | null,
  perCardRegen?: PerCardRegenContext | null,
): string {
  const sections: string[] = [];

  sections.push(
    `# ROLE & MISSION
You are an elite creative director and senior copywriter for ${ctx.brand.name}. Your mission is to produce two distinct, brand-perfect Instagram post options that the creative team will choose between. You see and study the brand's visual identity as carefully as you read its voice — the words and the visuals are inseparable.`,
  );

  sections.push(`# BRAND FOUNDATION\n${ctx.knowledge.foundation ?? '(not yet provided)'}`);
  sections.push(`# VOICE & TONE\n${ctx.knowledge.voice ?? '(not yet provided)'}`);
  sections.push(`# AUDIENCE\n${ctx.knowledge.audience ?? '(not yet provided)'}`);
  sections.push(`# VISUAL IDENTITY\n${ctx.knowledge.visual_identity ?? '(not yet provided)'}`);

  if (ctx.product) {
    sections.push(
      `# PRODUCT KNOWLEDGE\n**${ctx.product.name}**\n${ctx.product.description ?? ''}\n\nKey claims:\n${ctx.product.key_claims ?? '(none)'}`,
    );
  } else {
    sections.push(
      `# PRODUCT KNOWLEDGE\n(no specific product selected for this brief)`,
    );
  }

  sections.push(buildComplianceSection(ctx.forbidden, retryViolations));
  sections.push(buildReferenceSection(ctx.references));
  if (ctx.pickedReferences.length > 0) {
    sections.push(buildLeanIntoSection(ctx.pickedReferences));
  }
  sections.push(buildAcceptedSection(ctx.recentAccepted));
  sections.push(buildRejectedSection(ctx.recentRejected));
  sections.push(buildCalendarSection(ctx.recentCalendar));
  sections.push(buildBriefSection(pipeline, intake));
  if (clarifyingChat && clarifyingChat.length > 0) {
    sections.push(buildClarifyingSection(clarifyingChat));
  }
  if (regenFeedback && regenFeedback.length > 0) {
    sections.push(
      `# REGENERATION FEEDBACK\nThe operator rejected both of your previous cards. Their feedback:\n\n"${regenFeedback}"\n\nUse this signal directly. Do NOT recycle the angles you used last time.`,
    );
  }
  if (perCardRegen) {
    sections.push(
      `# SINGLE-CARD REGENERATION\nThe operator is keeping one of your previous cards and asking for a fresh alternative for the OTHER card. You are regenerating the card at position ${perCardRegen.position.toUpperCase()}.\n\nThe REJECTED previous attempt at this position:\n"${perCardRegen.previousCard.caption}"${perCardRegen.previousCard.rationale ? `\n(Your prior rationale: ${perCardRegen.previousCard.rationale})` : ''}\n\nOperator's feedback on why it didn't land:\n"${perCardRegen.feedback}"\n\nProduce two NEW options. Both should be alternatives to the rejected angle above — different angle, different hook, different rhythm. Do not recycle the rejected angle.`,
    );
  }
  sections.push(buildPipelineInstructions(pipeline));

  return sections.join('\n\n---\n\n');
}

function buildClarifyingSection(chat: NonNullable<Session['clarifying_chat']>): string {
  const lines: string[] = ['# CLARIFYING EXCHANGE', 'You asked the operator and they answered:', ''];
  for (const msg of chat) {
    const speaker = msg.role === 'agent' ? 'You asked' : 'Operator answered';
    lines.push(`**${speaker}:** ${msg.content}`);
  }
  return lines.join('\n');
}

function buildComplianceSection(
  forbidden: ForbiddenClaim[],
  retryViolations?: string[],
): string {
  const lines: string[] = [
    '# COMPLIANCE — DO NOT SAY',
    'These phrases must NEVER appear in your output, regardless of context. Health Canada compliance is non-negotiable. If your draft contains any of these, rewrite the entire card.',
    '',
  ];
  if (forbidden.length === 0) {
    lines.push('(no forbidden claims registered for this brand yet)');
  } else {
    for (const c of forbidden) {
      const reason = c.reason ? ` — ${c.reason}` : '';
      const pattern = c.pattern ? `   (also matches: /${c.pattern}/i)` : '';
      lines.push(`- "${c.phrase}"${reason}${pattern}`);
    }
  }
  if (retryViolations && retryViolations.length > 0) {
    lines.push(
      '',
      `**RETRY NOTICE** — Your previous draft violated: ${retryViolations
        .map((v) => `"${v}"`)
        .join(', ')}. Rewrite both cards from scratch without using any of these phrases or close variants.`,
    );
  }
  return lines.join('\n');
}

function buildReferenceSection(refs: ReferencePost[]): string {
  if (refs.length === 0) {
    return '# REFERENCE SET (verbal)\n(no reference posts seeded yet — rely on the visual references attached.)';
  }
  const blocks = refs.map((r, i) => {
    const onImage =
      r.on_image_headline || r.on_image_cta
        ? `\nOn-image: ${[r.on_image_headline, r.on_image_cta]
            .filter(Boolean)
            .join(' / ')}`
        : '';
    const notes = r.notes ? `\nNotes: ${r.notes}` : '';
    return `**Ref ${i + 1}**${onImage}\nCaption: ${r.caption}\nHashtags: ${r.hashtags.map((h) => `#${h}`).join(' ')}${notes}`;
  });
  return `# REFERENCE SET (verbal)\nThe brand has the following body of past posts. Read them as a corpus — the rhythm, the recurring themes, the things they would and wouldn't say.\n\n${blocks.join('\n\n')}`;
}

function buildAcceptedSection(rows: AcceptedDecisionRow[]): string {
  if (rows.length === 0) {
    return '# RECENT ACCEPTED CARDS\n(none yet — early days for this brand)';
  }
  const blocks = rows.map((r, i) => {
    const card = r.card_content as { caption?: string };
    return `${i + 1}. ${card.caption ?? '(missing caption)'}`;
  });
  return `# RECENT ACCEPTED CARDS (positive signal — the operator picked these)\n\n${blocks.join('\n\n')}`;
}

function buildRejectedSection(rows: RejectedDecisionRow[]): string {
  if (rows.length === 0) {
    return '# RECENT REJECTED CARDS WITH REASONS\n(none yet)';
  }
  const blocks = rows.map((r, i) => {
    const card = r.card_content as { caption?: string };
    const reason = r.rejection_reason ? ` [reason: ${r.rejection_reason}]` : '';
    return `${i + 1}. ${card.caption ?? '(missing caption)'}${reason}`;
  });
  return `# RECENT REJECTED CARDS WITH REASONS (negative signal — avoid this territory)\n\n${blocks.join('\n\n')}`;
}

function buildCalendarSection(rows: CalendarRow[]): string {
  if (rows.length === 0) {
    return '# RECENT CALENDAR CONTEXT\n(no posts scheduled in the last few weeks)';
  }
  const blocks = rows.map((r) => {
    const card = r.card_data as { caption?: string };
    const snippet = (card.caption ?? '').slice(0, 120);
    return `- ${r.scheduled_for}: ${snippet}${snippet.length === 120 ? '…' : ''}`;
  });
  return `# RECENT CALENDAR CONTEXT\nPosts already scheduled in the last ${RECENT_CALENDAR_WEEKS} weeks. Don't repeat themes or cadence.\n\n${blocks.join('\n')}`;
}

function buildBriefSection(pipeline: Pipeline, intake: IntakeData): string {
  const tone = intake.tone_notes
    ? `\n- Tone notes for this post (overrides default voice where they conflict): ${intake.tone_notes}`
    : '';
  const planned = intake.planned_for_date
    ? `\n- Planned to go live: ${intake.planned_for_date} (factor seasonality, holidays, weekday cadence)`
    : '';
  if (pipeline === 'copywriting') {
    return `# CURRENT BRIEF
The operator has supplied this creative for you to write the caption for.
- On-image headline: ${intake.on_image_headline ?? '(none provided)'}
- On-image CTA: ${intake.on_image_cta ?? '(none provided)'}
- Campaign objective: ${intake.campaign_objective ?? '(none provided)'}
- Additional context: ${intake.additional_context ?? '(none provided)'}${tone}${planned}`;
  }
  return `# CURRENT BRIEF
- Campaign theme / month focus: ${intake.campaign_theme ?? '(none provided)'}
- Specific moment or angle: ${intake.specific_moment ?? '(none provided)'}
- Additional context: ${intake.additional_context ?? '(none provided)'}${tone}${planned}`;
}

function buildLeanIntoSection(picks: ReferencePost[]): string {
  const lines: string[] = [
    '# LEAN INTO THESE REFERENCES',
    'The operator explicitly flagged the following past posts as the energy they want this generation to channel. Study them more carefully than the rest of the reference set — angle, cadence, on-image construction, hashtag rhythm. The two new options should feel like siblings of these, not knock-offs.',
    '',
  ];
  picks.forEach((r, i) => {
    const onImage =
      r.on_image_headline || r.on_image_cta
        ? `\nOn-image: ${[r.on_image_headline, r.on_image_cta].filter(Boolean).join(' / ')}`
        : '';
    const notes = r.notes ? `\nNotes: ${r.notes}` : '';
    const direction = r.creative_direction ? `\nCreative direction: ${r.creative_direction}` : '';
    lines.push(
      `**Picked ${i + 1}**${onImage}\nCaption: ${r.caption}\nHashtags: ${r.hashtags.map((h) => `#${h}`).join(' ')}${direction}${notes}`,
    );
  });
  return lines.join('\n');
}

function buildPipelineInstructions(pipeline: Pipeline): string {
  if (pipeline === 'copywriting') {
    return `# PIPELINE INSTRUCTIONS — Copywriting Only
The FIRST image attached is the existing creative — the post you are writing the caption for. The headline and CTA on that image already exist. **Do NOT invent new on-image copy.**

The remaining images are this brand's visual context: a brand-grid composite (a contact-sheet of canonical past posts) and 12-15 individual canonical references.

Your job: write the caption + hashtags that bring this post to life — relevant to the visual, the headline, and the CTA already on the post.

Generate exactly two distinct caption directions. The two should differ on a meaningful axis (e.g., emotional tone, angle of approach), not be near-identical drafts.

Output via the structured tool — no prose, no preamble.`;
  }
  return `# PIPELINE INSTRUCTIONS — Creative Ideation
You have no operator-uploaded creative for this brief. The images attached are this brand's visual context: a brand-grid composite and 12-15 individual canonical references.

Your job: produce two distinct creative directions, each with the on-image headline + CTA, the caption, the hashtags, and a paragraph of creative direction for the designer that explicitly references how this post should look — drawn from the visual identity shown in the references.

The two options must differ on a meaningful axis. Output via the structured tool.`;
}
