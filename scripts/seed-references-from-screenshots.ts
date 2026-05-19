/**
 * Seed reference_posts from Instagram screenshots.
 *
 *   tsx scripts/seed-references-from-screenshots.ts \
 *     --source /path/to/folder-of-IMG_*.PNG \
 *     --brand sambucol-ca
 *
 * For each image in the source folder, calls Claude vision (claude-sonnet-4-5)
 * to extract the on-image headline / CTA, the IG caption, hashtags, and a
 * short creative-direction sentence. Uploads the image to Supabase Storage
 * (reference-images bucket) and inserts a reference_posts row with
 * source='seeded' and is_canonical_example=false. The human curates which
 * ones to promote canonical via the Library UI.
 *
 * Flags:
 *   --source <dir>     folder of screenshots (required)
 *   --brand <slug>     brand to attach to (default sambucol-ca)
 *   --limit <N>        process only first N files (useful for piloting)
 *   --dry-run          extract + print, no DB writes
 *
 * Idempotent across re-runs: if a reference_posts row already exists for
 * this brand whose reference_image_url matches the storage path we would
 * use for an image, that file is skipped. Wipes do NOT happen — re-running
 * this script never destroys prior work.
 */

import { config as loadEnv } from 'dotenv';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { anthropic } from '@ai-sdk/anthropic';
import { generateObject } from 'ai';
import { z } from 'zod';
import sharp from 'sharp';
import { readFile, readdir } from 'node:fs/promises';
import { resolve, extname } from 'node:path';
import { existsSync } from 'node:fs';

import type { Database } from '../src/lib/supabase/types';

loadEnv({ path: resolve(process.cwd(), '.env.local') });

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY;

if (!SUPABASE_URL || !SERVICE_ROLE_KEY || !ANTHROPIC_API_KEY) {
  console.error('✗ Missing env vars. Need NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, ANTHROPIC_API_KEY.');
  process.exit(1);
}

const supabase: SupabaseClient<Database> = createClient<Database>(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

const model = anthropic('claude-sonnet-4-5');

const ExtractedSchema = z.object({
  on_image_headline: z
    .string()
    .nullable()
    .describe(
      'The large headline text shown directly on the Instagram post image itself (e.g. "Travel-Friendly Immunity", "Recover Twice As Fast"). Null if no clear headline is overlaid on the image.',
    ),
  on_image_cta: z
    .string()
    .nullable()
    .describe(
      'Call-to-action text shown on the image, e.g. "Available on Amazon", "Save 20% July 8-11", "ONLY ON amazon". Null if no CTA is on the image.',
    ),
  caption: z
    .string()
    .describe(
      "The full text of the Instagram caption shown below the post in the screenshot. Preserve line breaks using \\n. Do not include the username, the like count, the date, or the hashtag list — extract only the body of the caption text. If the caption is truncated by a '... more' link, capture as much as is visible.",
    ),
  hashtags: z
    .array(z.string())
    .describe(
      'The hashtags visible in or below the caption, as an array of strings WITHOUT the # symbol. e.g. ["SambucolCanada", "ImmuneSupport"]. Empty array if none visible.',
    ),
  creative_direction: z
    .string()
    .describe(
      'One or two sentences describing the visual scene of the post image. What is shown, the setting, the products visible, the lighting / mood. Future generations use this to understand visual patterns. Example: "Lifestyle scene of a woman at a desk with the Anti-Viral syrup composited in the foreground. Warm office lighting, lavender background wash."',
    ),
});

type Extracted = z.infer<typeof ExtractedSchema>;

const SYSTEM_PROMPT = `You are extracting structured metadata from an Instagram post screenshot.

The screenshot contains two parts:
  1. The post image itself, at the top (which may have on-image text overlay).
  2. Below the post, the Instagram caption, which may include hashtags inline or at the end.

Extract fields exactly as they appear. Preserve punctuation, line breaks (\\n), and emojis in the caption verbatim. If a field is genuinely absent (e.g. no headline on the image, or no hashtags), use null or an empty array — do not invent content.

When determining the on-image headline, only include text that is rendered AS PART OF the post creative (composited typography). Do not include the IG username, location, or interface chrome.`;

function parseArgs(): { source: string; brandSlug: string; limit: number | null; dryRun: boolean } {
  const args = process.argv.slice(2);
  let source: string | null = null;
  let brandSlug = 'sambucol-ca';
  let limit: number | null = null;
  let dryRun = false;

  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--source') source = args[++i];
    else if (a === '--brand') brandSlug = args[++i];
    else if (a === '--limit') limit = Number(args[++i]);
    else if (a === '--dry-run') dryRun = true;
  }
  if (!source) {
    console.error('✗ Missing --source <folder>');
    process.exit(1);
  }
  return { source, brandSlug, limit, dryRun };
}

async function main() {
  const { source, brandSlug, limit, dryRun } = parseArgs();
  if (!existsSync(source)) {
    console.error(`✗ Source folder not found: ${source}`);
    process.exit(1);
  }

  const { data: brand, error } = await supabase
    .from('brands')
    .select('id, slug, name')
    .eq('slug', brandSlug)
    .single();
  if (error || !brand) {
    console.error(`✗ Brand "${brandSlug}" not found. Run: npm run seed`);
    process.exit(1);
  }

  const entries = await readdir(source);
  const images = entries
    .filter((f) => /\.(png|jpe?g|webp)$/i.test(f))
    .sort();
  const targets = limit ? images.slice(0, limit) : images;

  console.log(`Extracting ${targets.length} reference${targets.length === 1 ? '' : 's'} for ${brand.name}`);
  console.log(`  source: ${source}`);
  if (dryRun) console.log('  mode:   DRY RUN (no DB writes)\n');
  else console.log('');

  let inserted = 0;
  let skipped = 0;
  let failed = 0;

  for (const filename of targets) {
    const imagePath = resolve(source, filename);
    // Supabase Storage keys can't contain spaces or many special chars; the
    // original filename is preserved as a row note via the agent's caption
    // notes, but the storage path uses a slugified version.
    const storagePath = `${brandSlug}/${slugifyFilename(filename)}`;
    const expectedPublicUrl = supabase.storage
      .from('reference-images')
      .getPublicUrl(storagePath).data.publicUrl;

    // Idempotency check: skip if this exact image already has a row.
    if (!dryRun) {
      const { data: existing } = await supabase
        .from('reference_posts')
        .select('id')
        .eq('brand_id', brand.id)
        .eq('reference_image_url', expectedPublicUrl)
        .maybeSingle();
      if (existing) {
        console.log(`  ⊙ skip   ${filename}  (already in DB)`);
        skipped++;
        continue;
      }
    }

    const buf = await readFile(imagePath);
    // Downscale for the API (5 MB limit, also Anthropic downscales >1568px anyway).
    const apiBuf = await sharp(buf)
      .resize({ width: 1568, height: 1568, fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 85 })
      .toBuffer();
    let extracted: Extracted;
    try {
      extracted = await extractFromImage(apiBuf, filename);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.log(`  ✗ extract failed for ${filename}: ${msg}`);
      failed++;
      continue;
    }

    console.log(`  ✓ ${filename}`);
    console.log(`      headline:  ${extracted.on_image_headline ?? '—'}`);
    console.log(`      cta:       ${extracted.on_image_cta ?? '—'}`);
    console.log(`      caption:   ${oneLine(extracted.caption, 100)}`);
    console.log(`      hashtags:  ${extracted.hashtags.length} (${extracted.hashtags.slice(0, 4).join(', ')}${extracted.hashtags.length > 4 ? ', …' : ''})`);

    if (dryRun) continue;

    // Upload image to storage.
    const ext = extname(filename).toLowerCase().replace('.', '') || 'png';
    const contentType =
      ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';
    const { error: upErr } = await supabase.storage
      .from('reference-images')
      .upload(storagePath, buf, { contentType, upsert: true });
    if (upErr) {
      console.log(`      ✗ upload failed: ${upErr.message}`);
      failed++;
      continue;
    }

    const { error: insErr } = await supabase.from('reference_posts').insert({
      brand_id: brand.id,
      source: 'seeded',
      reference_image_url: expectedPublicUrl,
      on_image_headline: extracted.on_image_headline,
      on_image_cta: extracted.on_image_cta,
      caption: extracted.caption,
      hashtags: extracted.hashtags,
      creative_direction: extracted.creative_direction,
      notes: 'Vision-extracted from Instagram screenshot. Review before promoting canonical.',
      is_canonical_example: false,
    });
    if (insErr) {
      console.log(`      ✗ insert failed: ${insErr.message}`);
      failed++;
      continue;
    }
    inserted++;
  }

  console.log(`\nDone. inserted=${inserted}  skipped=${skipped}  failed=${failed}`);
  if (inserted > 0) {
    console.log('  All inserted refs are non-canonical. Promote via Library → Reference Posts.');
  }
}

async function extractFromImage(buf: Buffer, filename: string): Promise<Extracted> {
  const result = await generateObject({
    model,
    schema: ExtractedSchema,
    system: SYSTEM_PROMPT,
    messages: [
      {
        role: 'user',
        content: [
          {
            type: 'text',
            text: `Extract the structured fields from this Instagram post screenshot (file: ${filename}).`,
          },
          { type: 'image', image: buf },
        ],
      },
    ],
    maxTokens: 1500,
  });
  return result.object;
}

function oneLine(s: string, max: number): string {
  const flat = s.replace(/\s+/g, ' ').trim();
  if (flat.length <= max) return flat;
  return flat.slice(0, max - 1) + '…';
}

function slugifyFilename(filename: string): string {
  const ext = extname(filename).toLowerCase();
  const base = filename.slice(0, filename.length - ext.length);
  const slug = base
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return `${slug || 'image'}${ext || '.png'}`;
}

main().catch((err) => {
  console.error('\n✗ Seed failed:', err);
  process.exit(1);
});
