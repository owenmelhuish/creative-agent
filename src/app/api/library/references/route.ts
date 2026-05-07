import { type NextRequest } from 'next/server';
import { randomUUID } from 'node:crypto';
import { getServiceSupabase } from '@/lib/supabase/server';
import { bad, fail, ok } from '@/lib/library/api';
import { regenerateBrandGrid } from '@/lib/library/grid';

export const runtime = 'nodejs';
export const maxDuration = 60;

const ACCEPTED_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

const MAX_FILE_BYTES = 12 * 1024 * 1024;

function parseHashtags(raw: unknown): string[] {
  if (typeof raw !== 'string') return [];
  return raw
    .split(/[\s,]+/)
    .map((s) => s.trim().replace(/^#/, ''))
    .filter((s) => s.length > 0);
}

function nullable(value: FormDataEntryValue | null): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const brandId = searchParams.get('brandId');
  if (!brandId) return bad('Missing brandId');

  try {
    const supabase = getServiceSupabase();
    const { data, error } = await supabase
      .from('reference_posts')
      .select('*')
      .eq('brand_id', brandId)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return ok({ references: data ?? [] });
  } catch (err) {
    return fail(err, 'Failed to load reference posts');
  }
}

export async function POST(request: NextRequest) {
  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return bad('Expected multipart/form-data');
  }

  const brandId = formData.get('brandId');
  if (typeof brandId !== 'string' || brandId.length === 0) {
    return bad('Missing brandId');
  }

  const file = formData.get('image');
  if (!(file instanceof File) || file.size === 0) {
    return bad('Reference image is required');
  }
  const ext = ACCEPTED_TYPES[file.type];
  if (!ext) return bad(`Unsupported image type: ${file.type}`);
  if (file.size > MAX_FILE_BYTES) return bad('Image must be ≤ 12MB');

  const caption = formData.get('caption');
  if (typeof caption !== 'string' || caption.trim().length === 0) {
    return bad('Caption is required');
  }

  const hashtags = parseHashtags(formData.get('hashtags'));
  if (hashtags.length === 0) return bad('At least one hashtag is required');

  const sourceRaw = formData.get('source');
  const source: 'seeded' | 'approved' = sourceRaw === 'approved' ? 'approved' : 'seeded';

  const isCanonical = formData.get('isCanonical') === 'true';

  try {
    const supabase = getServiceSupabase();

    const objectPath = `${brandId}/${randomUUID()}.${ext}`;
    const arrayBuffer = await file.arrayBuffer();
    const { error: uploadErr } = await supabase.storage
      .from('reference-images')
      .upload(objectPath, Buffer.from(arrayBuffer), {
        contentType: file.type,
        upsert: false,
      });
    if (uploadErr) throw uploadErr;

    const { data: publicData } = supabase.storage
      .from('reference-images')
      .getPublicUrl(objectPath);

    const { data: row, error: insertErr } = await supabase
      .from('reference_posts')
      .insert({
        brand_id: brandId,
        source,
        reference_image_url: publicData.publicUrl,
        on_image_headline: nullable(formData.get('onImageHeadline')),
        on_image_cta: nullable(formData.get('onImageCta')),
        caption: caption.trim(),
        hashtags,
        creative_direction: nullable(formData.get('creativeDirection')),
        notes: nullable(formData.get('notes')),
        is_canonical_example: isCanonical,
      })
      .select()
      .single();
    if (insertErr) throw insertErr;

    let gridUrl: string | null | undefined;
    if (isCanonical) {
      try {
        gridUrl = await regenerateBrandGrid(brandId);
      } catch (err) {
        console.error('[references] grid regen failed:', err);
      }
    }

    return ok({ reference: row, grid_composite_url: gridUrl }, { status: 201 });
  } catch (err) {
    return fail(err, 'Failed to create reference post');
  }
}
