import { type NextRequest } from 'next/server';
import { getServiceSupabase } from '@/lib/supabase/server';
import { bad, fail, ok, optionalString, requireString } from '@/lib/library/api';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const brandId = searchParams.get('brandId');
  if (!brandId) return bad('Missing brandId');

  try {
    const supabase = getServiceSupabase();
    const { data, error } = await supabase
      .from('products')
      .select('*')
      .eq('brand_id', brandId)
      .order('name', { ascending: true });
    if (error) throw error;
    return ok({ products: data ?? [] });
  } catch (err) {
    return fail(err, 'Failed to load products');
  }
}

export async function POST(request: NextRequest) {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return bad('Invalid JSON');
  }
  if (typeof payload !== 'object' || payload === null) return bad('Invalid payload');
  const body = payload as Record<string, unknown>;

  try {
    const brandId = requireString(body.brandId, 'brandId');
    const name = requireString(body.name, 'name');
    const description = optionalString(body.description);
    const keyClaims = optionalString(body.keyClaims);

    const supabase = getServiceSupabase();
    const { data, error } = await supabase
      .from('products')
      .insert({ brand_id: brandId, name, description, key_claims: keyClaims })
      .select()
      .single();
    if (error) throw error;
    return ok({ product: data }, { status: 201 });
  } catch (err) {
    return fail(err, 'Failed to create product');
  }
}
