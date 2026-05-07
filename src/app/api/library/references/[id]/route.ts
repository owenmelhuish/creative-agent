import { type NextRequest } from 'next/server';
import { getServiceSupabase } from '@/lib/supabase/server';
import { bad, fail, notFound, ok, optionalString } from '@/lib/library/api';
import { regenerateBrandGrid } from '@/lib/library/grid';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } },
) {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return bad('Invalid JSON');
  }
  if (typeof payload !== 'object' || payload === null) return bad('Invalid payload');
  const body = payload as Record<string, unknown>;

  const update: {
    caption?: string;
    on_image_headline?: string | null;
    on_image_cta?: string | null;
    creative_direction?: string | null;
    notes?: string | null;
    hashtags?: string[];
    is_canonical_example?: boolean;
  } = {};
  if (typeof body.caption === 'string') update.caption = body.caption.trim();
  if ('onImageHeadline' in body) update.on_image_headline = optionalString(body.onImageHeadline);
  if ('onImageCta' in body) update.on_image_cta = optionalString(body.onImageCta);
  if ('creativeDirection' in body) update.creative_direction = optionalString(body.creativeDirection);
  if ('notes' in body) update.notes = optionalString(body.notes);
  if (Array.isArray(body.hashtags)) {
    update.hashtags = body.hashtags
      .filter((h): h is string => typeof h === 'string')
      .map((h) => h.trim().replace(/^#/, ''))
      .filter((h) => h.length > 0);
  }
  if (typeof body.isCanonical === 'boolean') update.is_canonical_example = body.isCanonical;

  if (Object.keys(update).length === 0) return bad('No fields to update');

  try {
    const supabase = getServiceSupabase();

    const { data: before, error: beforeErr } = await supabase
      .from('reference_posts')
      .select('id, brand_id, is_canonical_example')
      .eq('id', params.id)
      .maybeSingle();
    if (beforeErr) throw beforeErr;
    if (!before) return notFound();

    const { data, error } = await supabase
      .from('reference_posts')
      .update(update)
      .eq('id', params.id)
      .select()
      .single();
    if (error) throw error;

    const canonicalChanged =
      typeof body.isCanonical === 'boolean' &&
      before.is_canonical_example !== body.isCanonical;

    let gridUrl: string | null | undefined;
    if (canonicalChanged) {
      try {
        gridUrl = await regenerateBrandGrid(before.brand_id);
      } catch (err) {
        console.error('[references] grid regen failed:', err);
      }
    }

    return ok({ reference: data, grid_composite_url: gridUrl });
  } catch (err) {
    return fail(err, 'Failed to update reference post');
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: { id: string } },
) {
  try {
    const supabase = getServiceSupabase();

    const { data: before, error: beforeErr } = await supabase
      .from('reference_posts')
      .select('id, brand_id, is_canonical_example, reference_image_url')
      .eq('id', params.id)
      .maybeSingle();
    if (beforeErr) throw beforeErr;
    if (!before) return notFound();

    const { error: delErr } = await supabase
      .from('reference_posts')
      .delete()
      .eq('id', params.id);
    if (delErr) throw delErr;

    if (before.is_canonical_example) {
      try {
        await regenerateBrandGrid(before.brand_id);
      } catch (err) {
        console.error('[references] grid regen failed:', err);
      }
    }

    return ok({ ok: true });
  } catch (err) {
    return fail(err, 'Failed to delete reference post');
  }
}
