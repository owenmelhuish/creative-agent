import 'server-only';
import sharp from 'sharp';
import { getServiceSupabase } from '@/lib/supabase/server';

const CELL_PX = 400;
const COLS = 3;
const MAX_ROWS = 5;
const MAX_IMAGES = COLS * MAX_ROWS;
const BACKGROUND = { r: 18, g: 18, b: 18 };

async function fetchImageBuffer(url: string): Promise<Buffer> {
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`Failed to fetch reference image (${res.status}): ${url}`);
  }
  const arr = await res.arrayBuffer();
  return Buffer.from(arr);
}

/**
 * Regenerate the canonical-example grid composite for a brand.
 * Per SPEC-2.md §6: 12 → 3x4, 15 → 3x5; we generalise to any count
 * up to MAX_IMAGES, padding empty cells with the dark background.
 *
 * Returns the new public URL, or null if there are no canonical examples
 * (in which case the brand row is cleared).
 *
 * NOTE: Spec calls for backgrounded generation. v1 runs this synchronously
 * in the request that toggles a canonical reference (see Week 2 README in
 * SPEC-2.md §10 — polish-after-function). Async queueing is a polish item.
 */
export async function regenerateBrandGrid(brandId: string): Promise<string | null> {
  const supabase = getServiceSupabase();

  const { data: brand, error: brandErr } = await supabase
    .from('brands')
    .select('id, slug')
    .eq('id', brandId)
    .single();
  if (brandErr || !brand) {
    throw brandErr ?? new Error(`Brand not found: ${brandId}`);
  }

  const { data: refs, error: refsErr } = await supabase
    .from('reference_posts')
    .select('reference_image_url')
    .eq('brand_id', brandId)
    .eq('is_canonical_example', true)
    .order('created_at', { ascending: true });
  if (refsErr) throw refsErr;

  const urls = (refs ?? []).map((r) => r.reference_image_url).slice(0, MAX_IMAGES);

  if (urls.length === 0) {
    const { error } = await supabase
      .from('brands')
      .update({
        grid_composite_url: null,
        grid_composite_updated_at: new Date().toISOString(),
      })
      .eq('id', brandId);
    if (error) throw error;
    return null;
  }

  const rows = Math.ceil(urls.length / COLS);
  const width = COLS * CELL_PX;
  const height = rows * CELL_PX;

  const cells = await Promise.all(
    urls.map(async (url) => {
      const buf = await fetchImageBuffer(url);
      return sharp(buf)
        .resize(CELL_PX, CELL_PX, { fit: 'cover', position: 'centre' })
        .jpeg({ quality: 88 })
        .toBuffer();
    }),
  );

  const overlays = cells.map((input, i) => ({
    input,
    left: (i % COLS) * CELL_PX,
    top: Math.floor(i / COLS) * CELL_PX,
  }));

  const composite = await sharp({
    create: { width, height, channels: 3, background: BACKGROUND },
  })
    .composite(overlays)
    .jpeg({ quality: 88 })
    .toBuffer();

  const path = `${brand.slug}/grid-${Date.now()}.jpg`;
  const { error: uploadErr } = await supabase.storage
    .from('brand-grids')
    .upload(path, composite, {
      contentType: 'image/jpeg',
      upsert: true,
    });
  if (uploadErr) throw uploadErr;

  const { data: publicData } = supabase.storage.from('brand-grids').getPublicUrl(path);
  const publicUrl = publicData.publicUrl;

  const { error: updateErr } = await supabase
    .from('brands')
    .update({
      grid_composite_url: publicUrl,
      grid_composite_updated_at: new Date().toISOString(),
    })
    .eq('id', brandId);
  if (updateErr) throw updateErr;

  return publicUrl;
}
