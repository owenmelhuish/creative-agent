import { type NextRequest } from 'next/server';
import { getServiceSupabase } from '@/lib/supabase/server';
import { bad, fail, ok, optionalString, requireString } from '@/lib/library/api';

function validateRegex(pattern: string | null): string | null {
  if (pattern === null) return null;
  try {
    new RegExp(pattern, 'i');
    return null;
  } catch {
    return `Invalid regex: ${pattern}`;
  }
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const brandId = searchParams.get('brandId');
  if (!brandId) return bad('Missing brandId');

  try {
    const supabase = getServiceSupabase();
    const { data, error } = await supabase
      .from('forbidden_claims')
      .select('*')
      .eq('brand_id', brandId)
      .order('phrase', { ascending: true });
    if (error) throw error;
    return ok({ claims: data ?? [] });
  } catch (err) {
    return fail(err, 'Failed to load claims');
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
    const phrase = requireString(body.phrase, 'phrase');
    const pattern = optionalString(body.pattern);
    const reason = optionalString(body.reason);

    const regexError = validateRegex(pattern);
    if (regexError) return bad(regexError);

    const supabase = getServiceSupabase();
    const { data, error } = await supabase
      .from('forbidden_claims')
      .insert({ brand_id: brandId, phrase, pattern, reason })
      .select()
      .single();
    if (error) throw error;
    return ok({ claim: data }, { status: 201 });
  } catch (err) {
    return fail(err, 'Failed to create claim');
  }
}
