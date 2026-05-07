import { type NextRequest } from 'next/server';
import { bad, fail, ok } from '@/lib/library/api';
import { previewQuestions } from '@/lib/agent/clarify';
import type { IntakeData, Pipeline } from '@/lib/supabase/types';

export const runtime = 'nodejs';
export const maxDuration = 60;

/**
 * POST /api/sessions/preview-questions
 * Backs the Stage 2 "What would you ask me?" escape hatch. Returns
 * 3-5 candidate questions based on the partial intake. The operator
 * may answer any/all and submit the brief; their answers become part
 * of additional_context.
 */
export async function POST(request: NextRequest) {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return bad('Invalid JSON');
  }
  if (typeof payload !== 'object' || payload === null) return bad('Invalid payload');
  const body = payload as { brandId?: string; pipeline?: string; intake?: IntakeData };

  if (typeof body.brandId !== 'string' || body.brandId.length === 0) {
    return bad('Missing brandId');
  }
  if (body.pipeline !== 'copywriting' && body.pipeline !== 'ideation') {
    return bad('Invalid pipeline');
  }
  const intake = (body.intake ?? {}) as IntakeData;

  try {
    const questions = await previewQuestions(body.brandId, body.pipeline as Pipeline, intake);
    return ok({ questions });
  } catch (err) {
    return fail(err, 'Failed to preview questions');
  }
}
