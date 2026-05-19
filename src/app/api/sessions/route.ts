import { type NextRequest } from 'next/server';
import { randomUUID } from 'node:crypto';
import { getServiceSupabase } from '@/lib/supabase/server';
import { bad, fail, ok } from '@/lib/library/api';
import { decideClarification } from '@/lib/agent/clarify';
import type { IntakeData, Pipeline, Session } from '@/lib/supabase/types';

export const runtime = 'nodejs';
export const maxDuration = 60;

const ACCEPTED_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};
const MAX_FILE_BYTES = 12 * 1024 * 1024;

function nullable(v: FormDataEntryValue | null): string | null {
  if (typeof v !== 'string') return null;
  const t = v.trim();
  return t.length === 0 ? null : t;
}

/**
 * POST /api/sessions — multipart form-data.
 * Creates a session row in stage='generating'. Generation itself is
 * triggered separately via POST /api/sessions/[id]/generate so the client
 * can render Stage 4 (narrated loading) while the model call runs.
 */
export async function POST(request: NextRequest) {
  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return bad('Expected multipart/form-data');
  }

  const brandId = formData.get('brandId');
  const pipelineRaw = formData.get('pipeline');
  if (typeof brandId !== 'string' || brandId.length === 0) return bad('Missing brandId');
  if (pipelineRaw !== 'copywriting' && pipelineRaw !== 'ideation') {
    return bad('Invalid pipeline');
  }
  const pipeline = pipelineRaw as Pipeline;

  const leanIntoRaw = formData.get('leanIntoReferenceIds');
  let leanIntoIds: string[] | null = null;
  if (typeof leanIntoRaw === 'string' && leanIntoRaw.trim().length > 0) {
    try {
      const parsed: unknown = JSON.parse(leanIntoRaw);
      if (Array.isArray(parsed)) {
        leanIntoIds = parsed
          .filter((x): x is string => typeof x === 'string' && x.length > 0)
          .slice(0, 3);
      }
    } catch {
      /* fall through — invalid JSON ignored */
    }
  }

  const intake: IntakeData = {
    product_id: nullable(formData.get('productId')),
    on_image_headline: nullable(formData.get('onImageHeadline')),
    on_image_cta: nullable(formData.get('onImageCta')),
    campaign_objective: nullable(formData.get('campaignObjective')),
    additional_context: nullable(formData.get('additionalContext')),
    campaign_theme: nullable(formData.get('campaignTheme')),
    specific_moment: nullable(formData.get('specificMoment')),
    tone_notes: nullable(formData.get('toneNotes')),
    planned_for_date: nullable(formData.get('plannedForDate')),
    lean_into_reference_ids: leanIntoIds,
  };

  let referenceImageUrl: string | null = null;

  try {
    const supabase = getServiceSupabase();

    if (pipeline === 'copywriting') {
      const file = formData.get('image');
      if (!(file instanceof File) || file.size === 0) {
        return bad('Copywriting pipeline requires an uploaded creative');
      }
      const ext = ACCEPTED_TYPES[file.type];
      if (!ext) return bad(`Unsupported image type: ${file.type}`);
      if (file.size > MAX_FILE_BYTES) return bad('Image must be ≤ 12MB');

      const objectPath = `${brandId}/${randomUUID()}.${ext}`;
      const buf = Buffer.from(await file.arrayBuffer());
      const { error: uploadErr } = await supabase.storage
        .from('session-uploads')
        .upload(objectPath, buf, { contentType: file.type, upsert: false });
      if (uploadErr) throw uploadErr;
      const { data: pub } = supabase.storage
        .from('session-uploads')
        .getPublicUrl(objectPath);
      referenceImageUrl = pub.publicUrl;
    }

    let initialStage: Session['stage'] = 'generating';
    let clarifyingChat: Session['clarifying_chat'] = null;

    if (pipeline === 'ideation') {
      try {
        const decision = await decideClarification(brandId, pipeline, intake);
        if (decision.needsClarification) {
          initialStage = 'clarifying';
          clarifyingChat = decision.questions.map((q) => ({
            role: 'agent' as const,
            content: q,
          }));
        }
      } catch (clarifyErr) {
        console.warn(
          '[sessions] clarify decision failed, proceeding to generate:',
          clarifyErr,
        );
        // Don't block the operator on a clarify failure — fall through to generation.
      }
    }

    const { data: session, error } = await supabase
      .from('sessions')
      .insert({
        brand_id: brandId,
        pipeline,
        stage: initialStage,
        intake_data: intake,
        reference_image_url: referenceImageUrl,
        clarifying_chat: clarifyingChat,
      })
      .select()
      .single();
    if (error || !session) throw error ?? new Error('Insert failed');

    return ok({ session: session as Session }, { status: 201 });
  } catch (err) {
    return fail(err, 'Failed to create session');
  }
}
