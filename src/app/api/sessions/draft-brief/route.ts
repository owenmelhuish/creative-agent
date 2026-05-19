import { type NextRequest } from 'next/server';
import { z } from 'zod';
import { bad, fail, ok } from '@/lib/library/api';
import { draftBrief } from '@/lib/agent/draft-brief';

export const runtime = 'nodejs';
export const maxDuration = 60;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const bodySchema = z.object({
  brandId: z.string().uuid(),
  plannedDate: z.string().regex(ISO_DATE),
  chatHistory: z
    .array(
      z.object({
        role: z.enum(['agent', 'operator']),
        content: z.string().min(1),
      }),
    )
    .max(10) // hard cap on the conversation length
    .optional(),
});

/**
 * POST /api/sessions/draft-brief
 *
 * Pre-session endpoint. Takes a target date + chat history and returns
 * the agent's latest message + the proposed structured draft. No session
 * is created yet — session creation happens once the operator confirms
 * the brief and submits the form.
 */
export async function POST(request: NextRequest) {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return bad('Invalid JSON');
  }
  const parsed = bodySchema.safeParse(payload);
  if (!parsed.success) {
    return bad(parsed.error.issues.map((i) => i.message).join('; '));
  }
  const { brandId, plannedDate, chatHistory } = parsed.data;

  try {
    const result = await draftBrief({
      brandId,
      plannedDate,
      chatHistory: chatHistory ?? [],
    });
    return ok(result);
  } catch (err) {
    return fail(err, 'Failed to draft brief');
  }
}
