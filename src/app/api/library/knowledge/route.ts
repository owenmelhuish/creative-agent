import { type NextRequest } from 'next/server';
import { getServiceSupabase } from '@/lib/supabase/server';
import { bad, fail, ok } from '@/lib/library/api';
import type { DocType } from '@/lib/supabase/types';

const DOC_TYPES: readonly DocType[] = [
  'foundation',
  'voice',
  'audience',
  'visual_identity',
] as const;

function isDocType(value: unknown): value is DocType {
  return typeof value === 'string' && (DOC_TYPES as readonly string[]).includes(value);
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const brandId = searchParams.get('brandId');
  const docType = searchParams.get('docType');
  if (!brandId) return bad('Missing brandId');
  if (!isDocType(docType)) return bad('Invalid docType');

  try {
    const supabase = getServiceSupabase();
    const { data, error } = await supabase
      .from('brand_knowledge')
      .select('*')
      .eq('brand_id', brandId)
      .eq('doc_type', docType)
      .maybeSingle();
    if (error) throw error;
    return ok({ knowledge: data ?? null });
  } catch (err) {
    return fail(err, 'Failed to load knowledge doc');
  }
}

export async function PUT(request: NextRequest) {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return bad('Invalid JSON');
  }
  if (typeof payload !== 'object' || payload === null) return bad('Invalid payload');
  const { brandId, docType, content } = payload as Record<string, unknown>;
  if (typeof brandId !== 'string' || brandId.length === 0) return bad('Missing brandId');
  if (!isDocType(docType)) return bad('Invalid docType');
  if (typeof content !== 'string') return bad('Missing content');

  try {
    const supabase = getServiceSupabase();
    const { data: existing, error: selectError } = await supabase
      .from('brand_knowledge')
      .select('id')
      .eq('brand_id', brandId)
      .eq('doc_type', docType)
      .maybeSingle();
    if (selectError) throw selectError;

    if (existing) {
      const { data, error } = await supabase
        .from('brand_knowledge')
        .update({ content, updated_at: new Date().toISOString() })
        .eq('id', existing.id)
        .select()
        .single();
      if (error) throw error;
      return ok({ knowledge: data });
    }

    const { data, error } = await supabase
      .from('brand_knowledge')
      .insert({ brand_id: brandId, doc_type: docType, content })
      .select()
      .single();
    if (error) throw error;
    return ok({ knowledge: data });
  } catch (err) {
    return fail(err, 'Failed to save knowledge doc');
  }
}
