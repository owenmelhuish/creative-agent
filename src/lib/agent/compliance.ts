import 'server-only';
import type { ForbiddenClaim, GeneratedCard } from '@/lib/supabase/types';

export type ComplianceResult = {
  card: GeneratedCard;
  violations: string[];
};

/**
 * Post-generation compliance scan per SPEC-2.md §6 — belt and suspenders.
 * The system prompt instructs the agent to avoid forbidden phrases; this
 * is the safety net that runs against the generated text before any card
 * is shown to the operator.
 *
 * Scans every text field on each card (caption, hashtags, rationale,
 * creative_direction, on_image headline + cta) for both:
 *   1. Case-insensitive substring match against `phrase`
 *   2. Optional regex (`pattern`) compiled with the /i flag
 */
export function scanCard(
  card: GeneratedCard,
  forbidden: ForbiddenClaim[],
): ComplianceResult {
  const haystack = collectText(card);
  const lower = haystack.toLowerCase();
  const violations = new Set<string>();

  for (const claim of forbidden) {
    const phrase = claim.phrase.trim();
    if (phrase.length > 0 && lower.includes(phrase.toLowerCase())) {
      violations.add(claim.phrase);
      continue;
    }
    if (claim.pattern) {
      try {
        const re = new RegExp(claim.pattern, 'i');
        if (re.test(haystack)) violations.add(claim.phrase);
      } catch {
        // Pattern won't compile (shouldn't happen — validated on save).
        // Skip silently rather than blocking generation on a corrupt row.
      }
    }
  }

  return { card, violations: Array.from(violations) };
}

function collectText(card: GeneratedCard): string {
  const parts: string[] = [card.caption, card.rationale, ...card.hashtags];
  if (card.creative_direction) parts.push(card.creative_direction);
  if (card.on_image) {
    parts.push(card.on_image.headline, card.on_image.cta);
  }
  return parts.filter(Boolean).join('\n');
}
