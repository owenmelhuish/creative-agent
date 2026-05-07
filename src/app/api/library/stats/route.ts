import { type NextRequest } from 'next/server';
import { getServiceSupabase } from '@/lib/supabase/server';
import { bad, fail, ok } from '@/lib/library/api';
import type { Pipeline } from '@/lib/supabase/types';

export const runtime = 'nodejs';

const TREND_WEEKS = 12;

type DecisionRow = {
  decision: 'accepted' | 'rejected';
  pipeline: Pipeline;
  rejection_reason: string | null;
  created_at: string;
};

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const brandId = searchParams.get('brandId');
  if (!brandId) return bad('Missing brandId');

  try {
    const supabase = getServiceSupabase();

    const since = new Date(Date.now() - TREND_WEEKS * 7 * 86_400_000).toISOString();

    const [{ data: decisions, error: dErr }, { count: approvedCount, error: aErr }] =
      await Promise.all([
        supabase
          .from('card_decisions')
          .select('decision, pipeline, rejection_reason, created_at')
          .eq('brand_id', brandId)
          .gte('created_at', since),
        supabase
          .from('approved_posts')
          .select('id', { count: 'exact', head: true })
          .eq('brand_id', brandId),
      ]);
    if (dErr) throw dErr;
    if (aErr) throw aErr;

    const rows = (decisions ?? []) as DecisionRow[];

    // Acceptance rate: accepted / (accepted + rejected). card_decisions
    // logs both halves of every pair (winner accepted, loser rejected) so
    // the denominator is the full pair count × 2 for any active brand.
    const accepted = rows.filter((r) => r.decision === 'accepted').length;
    const rejected = rows.filter((r) => r.decision === 'rejected').length;
    const overallRate = accepted + rejected > 0 ? accepted / (accepted + rejected) : null;

    const perPipeline: Record<Pipeline, { accepted: number; rejected: number; rate: number | null }> = {
      copywriting: { accepted: 0, rejected: 0, rate: null },
      ideation: { accepted: 0, rejected: 0, rate: null },
    };
    for (const r of rows) {
      const slot = perPipeline[r.pipeline];
      if (!slot) continue;
      if (r.decision === 'accepted') slot.accepted += 1;
      else slot.rejected += 1;
    }
    for (const k of Object.keys(perPipeline) as Pipeline[]) {
      const s = perPipeline[k];
      const total = s.accepted + s.rejected;
      s.rate = total > 0 ? s.accepted / total : null;
    }

    // Top rejection reasons.
    const reasonCounts = new Map<string, number>();
    for (const r of rows) {
      if (r.decision === 'rejected') {
        const key = (r.rejection_reason ?? '(unspecified)').trim() || '(unspecified)';
        reasonCounts.set(key, (reasonCounts.get(key) ?? 0) + 1);
      }
    }
    const topReasons = Array.from(reasonCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([reason, count]) => ({ reason, count }));

    // 12-week trend buckets, oldest → newest.
    const trend = bucketTrend(rows);

    return ok({
      overallRate,
      acceptedCount: accepted,
      rejectedCount: rejected,
      approvedPosts: approvedCount ?? 0,
      perPipeline,
      topReasons,
      trend,
      windowWeeks: TREND_WEEKS,
    });
  } catch (err) {
    return fail(err, 'Failed to load stats');
  }
}

function bucketTrend(rows: DecisionRow[]): Array<{
  weekStart: string;
  accepted: number;
  rejected: number;
  rate: number | null;
}> {
  const now = new Date();
  // Anchor each bucket at the most recent Sunday going backwards.
  const anchor = new Date(now);
  anchor.setUTCHours(0, 0, 0, 0);
  anchor.setUTCDate(anchor.getUTCDate() - anchor.getUTCDay());

  const buckets: Array<{ weekStart: string; accepted: number; rejected: number; rate: number | null }> = [];
  for (let i = TREND_WEEKS - 1; i >= 0; i--) {
    const start = new Date(anchor);
    start.setUTCDate(anchor.getUTCDate() - i * 7);
    buckets.push({
      weekStart: start.toISOString().slice(0, 10),
      accepted: 0,
      rejected: 0,
      rate: null,
    });
  }

  for (const r of rows) {
    const d = new Date(r.created_at);
    for (let i = buckets.length - 1; i >= 0; i--) {
      const bucketDate = new Date(`${buckets[i].weekStart}T00:00:00Z`);
      if (d >= bucketDate) {
        if (r.decision === 'accepted') buckets[i].accepted += 1;
        else buckets[i].rejected += 1;
        break;
      }
    }
  }
  for (const b of buckets) {
    const total = b.accepted + b.rejected;
    b.rate = total > 0 ? b.accepted / total : null;
  }
  return buckets;
}
