import { type NextRequest } from 'next/server';
import { getServiceSupabase } from '@/lib/supabase/server';
import { bad, fail, ok } from '@/lib/library/api';
import type { ApprovedPost } from '@/lib/supabase/types';

export const runtime = 'nodejs';

const MONTH_RE = /^\d{4}-\d{2}$/;

/**
 * GET /api/calendar/posts?month=YYYY-MM&brandId=<id|all>
 * Returns approved posts whose scheduled_for falls within the requested
 * month, joined with brand info for the All Brands view's accent dots.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const month = searchParams.get('month');
  const brandId = searchParams.get('brandId');

  if (!month || !MONTH_RE.test(month)) return bad('month must be YYYY-MM');
  if (!brandId) return bad('Missing brandId (use "all" for the cross-brand view)');

  const start = `${month}-01`;
  const end = nextMonthStart(month);

  try {
    const supabase = getServiceSupabase();
    let query = supabase
      .from('approved_posts')
      .select(
        'id, brand_id, session_id, card_data, reference_image_url, scheduled_for, scheduled_time, created_at',
      )
      .gte('scheduled_for', start)
      .lt('scheduled_for', end)
      .order('scheduled_for', { ascending: true });

    if (brandId !== 'all') {
      query = query.eq('brand_id', brandId);
    }

    const { data: posts, error } = await query;
    if (error) throw error;

    const brandIds = Array.from(new Set((posts ?? []).map((p) => p.brand_id)));
    const brands =
      brandIds.length === 0
        ? []
        : (
            await supabase
              .from('brands')
              .select('id, slug, name, accent_color, ig_handle')
              .in('id', brandIds)
          ).data ?? [];

    return ok({ posts: (posts ?? []) as ApprovedPost[], brands });
  } catch (err) {
    return fail(err, 'Failed to load calendar posts');
  }
}

function nextMonthStart(month: string): string {
  const [y, m] = month.split('-').map((s) => parseInt(s, 10));
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
  return `${next}-01`;
}
