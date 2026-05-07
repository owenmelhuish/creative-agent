import { type NextRequest } from 'next/server';
import { regenerateBrandGrid } from '@/lib/library/grid';
import { getServiceSupabase } from '@/lib/supabase/server';
import { bad, fail, ok } from '@/lib/library/api';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const brandId = searchParams.get('brandId');
  if (!brandId) return bad('Missing brandId');

  try {
    const supabase = getServiceSupabase();
    const [{ data: brand, error: brandErr }, { count, error: countErr }] = await Promise.all([
      supabase
        .from('brands')
        .select('grid_composite_url, grid_composite_updated_at')
        .eq('id', brandId)
        .single(),
      supabase
        .from('reference_posts')
        .select('id', { count: 'exact', head: true })
        .eq('brand_id', brandId)
        .eq('is_canonical_example', true),
    ]);
    if (brandErr) throw brandErr;
    if (countErr) throw countErr;

    return ok({
      grid_composite_url: brand?.grid_composite_url ?? null,
      grid_composite_updated_at: brand?.grid_composite_updated_at ?? null,
      canonical_count: count ?? 0,
    });
  } catch (err) {
    return fail(err, 'Failed to load brand grid metadata');
  }
}

export async function POST(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const brandId = searchParams.get('brandId');
  if (!brandId) return bad('Missing brandId');

  try {
    const url = await regenerateBrandGrid(brandId);
    return ok({ grid_composite_url: url });
  } catch (err) {
    return fail(err, 'Failed to regenerate brand grid');
  }
}
