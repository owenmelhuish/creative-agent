/**
 * Bulk-seed a brand's Library from a structured seed folder.
 *
 *   tsx scripts/seed-sambucol.ts --source /path/to/sambucol-seed
 *
 * Folder layout expected (matches the Sambucol seed package shape):
 *
 *   <source>/
 *     01-brand-foundation.md      → brand_knowledge (doc_type='foundation')
 *     02-voice-and-tone.md        → brand_knowledge (doc_type='voice')
 *     03-audience.md              → brand_knowledge (doc_type='audience')
 *     04-visual-identity.md       → brand_knowledge (doc_type='visual_identity')
 *     05-products.md              → products
 *     06-forbidden-claims.md      → forbidden_claims (string + regex)
 *     07-reference-posts.md       → reference_posts (metadata)
 *     reference-posts/*.png       → uploaded to storage, linked from reference_posts
 *
 * IDEMPOTENT. On every run, this script:
 *   1. Upserts the brand row (slug, name, accent_color, ig_handle).
 *   2. DELETES every existing brand_knowledge, product, forbidden_claim, and
 *      reference_post row whose source='seeded' for the brand.
 *   3. RE-INSERTS the full set from the seed folder.
 *   4. Uploads reference images (upsert: true), regenerates the brand grid.
 *
 * Approved posts (decision-derived reference_posts with source='approved') and
 * sessions / calendar entries are left untouched.
 */

import { config as loadEnv } from 'dotenv';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import sharp from 'sharp';
import { readFile } from 'node:fs/promises';
import { resolve, basename, extname } from 'node:path';
import { existsSync } from 'node:fs';

import type { Database, DocType } from '../src/lib/supabase/types';

loadEnv({ path: resolve(process.cwd(), '.env.local') });

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
  console.error('✗ Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local');
  process.exit(1);
}

const supabase: SupabaseClient<Database> = createClient<Database>(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

// ---- args -----------------------------------------------------------

function parseArgs(): { source: string; brandSlug: string; dryRun: boolean } {
  const args = process.argv.slice(2);
  let source: string | null = null;
  let brandSlug = 'sambucol-ca';
  let dryRun = false;

  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--source') source = args[++i];
    else if (a === '--brand') brandSlug = args[++i];
    else if (a === '--dry-run') dryRun = true;
    else if (a.startsWith('--source=')) source = a.slice('--source='.length);
    else if (a.startsWith('--brand=')) brandSlug = a.slice('--brand='.length);
  }
  if (!source) {
    console.error('✗ Missing --source <path-to-seed-folder>');
    console.error('  e.g. tsx scripts/seed-sambucol.ts --source /Users/you/Downloads/sambucol-seed');
    process.exit(1);
  }
  return { source, brandSlug, dryRun };
}

// ---- brand identity (matches sambucol-seed/README.md) ---------------

const BRAND_IDENTITY: Record<string, { name: string; accent_color: string; ig_handle: string }> = {
  'sambucol-ca': {
    name: 'Sambucol Canada',
    accent_color: '#6B3FA0',
    ig_handle: '@sambucolcanada',
  },
  'promensil-ca': {
    name: 'Promensil Canada',
    accent_color: '#E0656A',
    ig_handle: '@promensilcanada',
  },
};

// ---- markdown parsers ----------------------------------------------

type ParsedProduct = {
  name: string;
  description: string | null;
  key_claims: string | null;
};

function parseProducts(md: string): ParsedProduct[] {
  // Split on level-2 headings. The product sections are the ones whose
  // heading text begins with the brand-product prefix ("Sambucol" for now).
  // The README's seed file also contains `## Bundles…` and `## Notes…` —
  // those are skipped via the prefix check.
  const sections = md.split(/^##\s+/m).slice(1);
  const products: ParsedProduct[] = [];

  for (const raw of sections) {
    const [headingLine, ...rest] = raw.split('\n');
    const name = headingLine.trim();
    if (!/^Sambucol|^Promensil/i.test(name)) continue;
    const body = rest.join('\n');

    const format = extractLabeled(body, 'Format');
    const shortDesc = extractLabeled(body, 'Short description');
    const whenToUse = extractLabeled(body, 'When to use this product in copy');
    const keyClaims = extractBulletList(body, 'Key approved claims');

    const descLines: string[] = [];
    if (shortDesc) descLines.push(shortDesc);
    if (format) descLines.push(`Format: ${format}`);
    if (whenToUse) descLines.push(`When to use: ${whenToUse}`);

    products.push({
      name,
      description: descLines.length > 0 ? descLines.join('\n\n') : null,
      key_claims: keyClaims.length > 0 ? keyClaims.map((c) => `- ${c}`).join('\n') : null,
    });
  }
  return products;
}

function extractLabeled(body: string, label: string): string | null {
  // Matches `**Label:** value` and grabs everything up to the next `**Label2:**`
  // or a blank line followed by `**` (next labeled block) or the end of the
  // section. We keep it simple: take the value to end-of-line.
  const re = new RegExp(`^\\*\\*${escapeRe(label)}:\\*\\*\\s*(.+?)$`, 'm');
  const m = body.match(re);
  return m ? m[1].trim() : null;
}

function extractBulletList(body: string, label: string): string[] {
  // Match the label line whether or not it has inline trailing text — bullets
  // begin on the next line either way.
  const re = new RegExp(`^\\*\\*${escapeRe(label)}:\\*\\*.*$`, 'm');
  const m = re.exec(body);
  if (!m) return [];
  const start = m.index + m[0].length;
  const after = body.slice(start);
  const lines = after.split('\n');
  const items: string[] = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith('- ')) items.push(trimmed.slice(2).trim());
    else if (trimmed.length === 0) continue;
    else break; // hit the next labeled block or paragraph
  }
  return items;
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// ---- forbidden claims -----------------------------------------------

type ParsedClaim = {
  phrase: string;
  pattern: string | null;
  reason: string | null;
};

function parseForbiddenClaims(md: string): ParsedClaim[] {
  const claims: ParsedClaim[] = [];

  // String-match section: under `## Hard-Block Phrases (string match)`,
  // each `### Category` introduces a list of `- "phrase"` items followed
  // by `**Reason:** ...`.
  const hardBlockMatch = md.match(/^##\s+Hard-Block Phrases[\s\S]*?(?=^##\s+)/m);
  if (hardBlockMatch) {
    const block = hardBlockMatch[0];
    const subsections = block.split(/^###\s+/m).slice(1);
    for (const sub of subsections) {
      const [headingLine, ...rest] = sub.split('\n');
      const body = rest.join('\n');
      const reasonMatch = body.match(/^\*\*Reason:\*\*\s+([\s\S]+?)(?=\n\n|\n###|$)/m);
      const reason = reasonMatch ? reasonMatch[1].trim().replace(/\s+/g, ' ') : null;

      const lines = body.split('\n');
      for (const line of lines) {
        const t = line.trim();
        if (!t.startsWith('- ')) continue;
        // Strip surrounding quotes.
        let phrase = t.slice(2).trim();
        phrase = phrase.replace(/^["“'](.*)["”']$/, '$1').trim();
        if (phrase.length === 0) continue;
        claims.push({ phrase, pattern: null, reason });
      }
    }
  }

  // Pattern-based section: `## Pattern-Based Blocks (regex)` — each line is
  // `` - `/pattern/flags` — description ``.
  const regexMatch = md.match(/^##\s+Pattern-Based Blocks[\s\S]*?(?=^##\s+)/m);
  if (regexMatch) {
    const block = regexMatch[0];
    const lines = block.split('\n');
    for (const line of lines) {
      const t = line.trim();
      if (!t.startsWith('- ')) continue;
      const m = t.match(/^-\s+`\/(.+?)\/([a-z]*)`\s*(?:—|-)\s*(.+)$/);
      if (!m) continue;
      const [, pattern, , description] = m;
      claims.push({
        phrase: description.trim(),
        pattern,
        reason: 'Pattern-based block from forbidden-claims seed.',
      });
    }
  }

  return claims;
}

// ---- reference posts ------------------------------------------------

type ParsedReference = {
  image_filename: string;
  source: 'seeded';
  on_image_headline: string | null;
  on_image_cta: string | null;
  caption: string;
  hashtags: string[];
  creative_direction: string | null;
  notes: string | null;
  is_canonical_example: boolean;
};

function parseReferencePosts(md: string): ParsedReference[] {
  const sections = md.split(/^##\s+Post\s+\d+/m).slice(1);
  const posts: ParsedReference[] = [];

  for (const raw of sections) {
    const fields = parseFieldBlock(raw);
    const filename = fields.image_filename;
    if (!filename) continue;

    const hashtags = parseHashtags(fields.hashtags ?? '[]');
    const cta = fields.on_image_cta;
    const onImageCta = cta && !/^\(none/i.test(cta) ? cta : null;

    posts.push({
      image_filename: filename,
      source: 'seeded',
      on_image_headline: fields.on_image_headline ?? null,
      on_image_cta: onImageCta,
      caption: fields.caption ?? '',
      hashtags,
      creative_direction: fields.creative_direction ?? null,
      notes: fields.notes ?? null,
      is_canonical_example: /^true$/i.test(fields.is_canonical_example ?? 'false'),
    });
  }
  return posts;
}

function parseFieldBlock(section: string): Record<string, string> {
  // Each section is a list of `- **field:** value` items, where some values
  // are multi-line literal blocks introduced by `|` and indented.
  const out: Record<string, string> = {};
  const lines = section.split('\n');
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const m = line.match(/^-\s+\*\*([a-z_]+):\*\*\s*(.*)$/i);
    if (!m) {
      i++;
      continue;
    }
    const key = m[1].trim().toLowerCase();
    const inlineValue = m[2];
    if (inlineValue.trim() === '|') {
      // Multi-line block: collect indented lines until the next bullet field.
      const collected: string[] = [];
      i++;
      while (i < lines.length) {
        const next = lines[i];
        if (/^-\s+\*\*[a-z_]+:\*\*/i.test(next)) break;
        // Strip the leading 4-space indent if present; otherwise keep verbatim.
        collected.push(next.replace(/^ {1,4}/, ''));
        i++;
      }
      out[key] = collected.join('\n').replace(/\s+$/g, '');
    } else {
      out[key] = inlineValue.trim();
      i++;
    }
  }
  return out;
}

function parseHashtags(s: string): string[] {
  // Stored as JSON array in the markdown: ["Foo", "Bar", ...]
  try {
    const parsed = JSON.parse(s);
    if (Array.isArray(parsed)) return parsed.map((x) => String(x));
  } catch {
    /* fall through */
  }
  return [];
}

// ---- grid composite (inlined to avoid importing 'server-only' modules)

async function regenerateBrandGrid(brandId: string, slug: string): Promise<string | null> {
  const CELL = 400;
  const COLS = 3;
  const MAX_ROWS = 5;
  const MAX = COLS * MAX_ROWS;
  const BG = { r: 18, g: 18, b: 18 };

  const { data: refs, error } = await supabase
    .from('reference_posts')
    .select('reference_image_url')
    .eq('brand_id', brandId)
    .eq('is_canonical_example', true)
    .order('created_at', { ascending: true });
  if (error) throw error;

  const urls = (refs ?? []).map((r) => r.reference_image_url).slice(0, MAX);
  if (urls.length === 0) {
    await supabase
      .from('brands')
      .update({ grid_composite_url: null, grid_composite_updated_at: new Date().toISOString() })
      .eq('id', brandId);
    return null;
  }

  const rows = Math.ceil(urls.length / COLS);
  const width = COLS * CELL;
  const height = rows * CELL;

  const cells = await Promise.all(
    urls.map(async (url) => {
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) throw new Error(`Fetch ${res.status} for ${url}`);
      const buf = Buffer.from(await res.arrayBuffer());
      return sharp(buf).resize(CELL, CELL, { fit: 'cover', position: 'centre' }).jpeg({ quality: 88 }).toBuffer();
    }),
  );
  const overlays = cells.map((input, i) => ({
    input,
    left: (i % COLS) * CELL,
    top: Math.floor(i / COLS) * CELL,
  }));
  const composite = await sharp({ create: { width, height, channels: 3, background: BG } })
    .composite(overlays)
    .jpeg({ quality: 88 })
    .toBuffer();

  const path = `${slug}/grid-${Date.now()}.jpg`;
  const { error: uploadErr } = await supabase.storage
    .from('brand-grids')
    .upload(path, composite, { contentType: 'image/jpeg', upsert: true });
  if (uploadErr) throw uploadErr;

  const { data: publicData } = supabase.storage.from('brand-grids').getPublicUrl(path);
  const publicUrl = publicData.publicUrl;

  const { error: updateErr } = await supabase
    .from('brands')
    .update({ grid_composite_url: publicUrl, grid_composite_updated_at: new Date().toISOString() })
    .eq('id', brandId);
  if (updateErr) throw updateErr;

  return publicUrl;
}

// ---- main -----------------------------------------------------------

async function main() {
  const { source, brandSlug, dryRun } = parseArgs();
  const identity = BRAND_IDENTITY[brandSlug];
  if (!identity) {
    console.error(`✗ Unknown brand slug "${brandSlug}". Known: ${Object.keys(BRAND_IDENTITY).join(', ')}`);
    process.exit(1);
  }
  if (!existsSync(source)) {
    console.error(`✗ Seed folder not found: ${source}`);
    process.exit(1);
  }

  if (dryRun) {
    await dryRunPreview(source);
    return;
  }

  console.log(`Seeding ${identity.name} from ${source}\n`);

  // 1. Upsert brand row.
  const { data: brand, error: brandErr } = await supabase
    .from('brands')
    .upsert({ slug: brandSlug, ...identity }, { onConflict: 'slug' })
    .select('id, slug, name')
    .single();
  if (brandErr || !brand) {
    console.error(`✗ Brand upsert failed: ${brandErr?.message ?? 'no row'}`);
    process.exit(1);
  }
  const brandId = brand.id;
  console.log(`  brand   ✓ ${brand.name}  (${brandId})`);

  // 2. Wipe existing seeded library rows for this brand.
  await wipeBrandLibrary(brandId);
  console.log('  reset   ✓ cleared knowledge / products / claims / seeded references');

  // 3. Knowledge docs.
  await seedKnowledge(source, brandId);

  // 4. Products.
  await seedProducts(source, brandId);

  // 5. Forbidden claims.
  await seedClaims(source, brandId);

  // 6. Reference posts + image uploads.
  await seedReferencePosts(source, brandId, brandSlug);

  // 7. Brand grid composite.
  console.log('  grid    … building composite from canonical examples');
  const gridUrl = await regenerateBrandGrid(brandId, brandSlug);
  if (gridUrl) console.log(`  grid    ✓ ${gridUrl}`);
  else console.log('  grid    — no canonical examples, grid cleared');

  console.log('\nDone.');
}

async function wipeBrandLibrary(brandId: string) {
  const deletes = [
    supabase.from('brand_knowledge').delete().eq('brand_id', brandId),
    supabase.from('products').delete().eq('brand_id', brandId),
    supabase.from('forbidden_claims').delete().eq('brand_id', brandId),
    supabase.from('reference_posts').delete().eq('brand_id', brandId).eq('source', 'seeded'),
  ];
  for (const p of deletes) {
    const { error } = await p;
    if (error) throw error;
  }
}

async function seedKnowledge(source: string, brandId: string) {
  const map: Array<[string, DocType]> = [
    ['01-brand-foundation.md', 'foundation'],
    ['02-voice-and-tone.md', 'voice'],
    ['03-audience.md', 'audience'],
    ['04-visual-identity.md', 'visual_identity'],
  ];
  for (const [file, docType] of map) {
    const path = resolve(source, file);
    if (!existsSync(path)) {
      console.log(`  knowledge  · skipped ${docType} (no ${file})`);
      continue;
    }
    const content = await readFile(path, 'utf8');
    const { error } = await supabase.from('brand_knowledge').insert({
      brand_id: brandId,
      doc_type: docType,
      content,
    });
    if (error) throw error;
    console.log(`  knowledge  ✓ ${docType.padEnd(15)} (${content.length} chars)`);
  }
}

async function seedProducts(source: string, brandId: string) {
  const path = resolve(source, '05-products.md');
  if (!existsSync(path)) {
    console.log('  products   · skipped (no 05-products.md)');
    return;
  }
  const md = await readFile(path, 'utf8');
  const parsed = parseProducts(md);
  if (parsed.length === 0) {
    console.log('  products   · 0 parsed');
    return;
  }
  const rows = parsed.map((p) => ({ brand_id: brandId, ...p }));
  const { error } = await supabase.from('products').insert(rows);
  if (error) throw error;
  console.log(`  products   ✓ ${parsed.length}`);
  for (const p of parsed) console.log(`             · ${p.name}`);
}

async function seedClaims(source: string, brandId: string) {
  const path = resolve(source, '06-forbidden-claims.md');
  if (!existsSync(path)) {
    console.log('  claims     · skipped (no 06-forbidden-claims.md)');
    return;
  }
  const md = await readFile(path, 'utf8');
  const parsed = parseForbiddenClaims(md);
  if (parsed.length === 0) {
    console.log('  claims     · 0 parsed');
    return;
  }
  const rows = parsed.map((c) => ({ brand_id: brandId, ...c }));
  const { error } = await supabase.from('forbidden_claims').insert(rows);
  if (error) throw error;
  const stringCount = parsed.filter((c) => !c.pattern).length;
  const regexCount = parsed.length - stringCount;
  console.log(`  claims     ✓ ${parsed.length}  (${stringCount} string, ${regexCount} regex)`);
}

async function seedReferencePosts(source: string, brandId: string, brandSlug: string) {
  const path = resolve(source, '07-reference-posts.md');
  if (!existsSync(path)) {
    console.log('  refs       · skipped (no 07-reference-posts.md)');
    return;
  }
  const md = await readFile(path, 'utf8');
  const parsed = parseReferencePosts(md);
  if (parsed.length === 0) {
    console.log('  refs       · 0 parsed');
    return;
  }

  const imageDir = resolve(source, 'reference-posts');
  let uploaded = 0;
  let canonical = 0;

  for (const ref of parsed) {
    const imagePath = resolve(imageDir, ref.image_filename);
    if (!existsSync(imagePath)) {
      console.log(`  refs       ✗ image missing: ${ref.image_filename}`);
      continue;
    }
    const buf = await readFile(imagePath);
    const ext = extname(ref.image_filename).toLowerCase().replace('.', '') || 'png';
    const storagePath = `${brandSlug}/${basename(ref.image_filename)}`;
    const contentType =
      ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';

    const { error: upErr } = await supabase.storage
      .from('reference-images')
      .upload(storagePath, buf, { contentType, upsert: true });
    if (upErr) throw upErr;
    const { data: pub } = supabase.storage.from('reference-images').getPublicUrl(storagePath);
    const publicUrl = pub.publicUrl;

    const { error: insErr } = await supabase.from('reference_posts').insert({
      brand_id: brandId,
      source: 'seeded',
      reference_image_url: publicUrl,
      on_image_headline: ref.on_image_headline,
      on_image_cta: ref.on_image_cta,
      caption: ref.caption,
      hashtags: ref.hashtags,
      creative_direction: ref.creative_direction,
      notes: ref.notes,
      is_canonical_example: ref.is_canonical_example,
    });
    if (insErr) throw insErr;
    uploaded++;
    if (ref.is_canonical_example) canonical++;
    console.log(`  refs       ✓ ${ref.image_filename}${ref.is_canonical_example ? '  [canonical]' : ''}`);
  }

  console.log(`  refs       ✓ ${uploaded} uploaded  (${canonical} canonical)`);
}

async function dryRunPreview(source: string) {
  console.log(`Dry run — parsing ${source}\n`);

  const knowledge: Array<[string, DocType]> = [
    ['01-brand-foundation.md', 'foundation'],
    ['02-voice-and-tone.md', 'voice'],
    ['03-audience.md', 'audience'],
    ['04-visual-identity.md', 'visual_identity'],
  ];
  for (const [file, docType] of knowledge) {
    const path = resolve(source, file);
    if (!existsSync(path)) {
      console.log(`knowledge  · skipped ${docType} (no ${file})`);
      continue;
    }
    const content = await readFile(path, 'utf8');
    console.log(`knowledge  ✓ ${docType.padEnd(15)} (${content.length} chars)`);
  }

  const prodPath = resolve(source, '05-products.md');
  if (existsSync(prodPath)) {
    const products = parseProducts(await readFile(prodPath, 'utf8'));
    console.log(`\nproducts   ✓ ${products.length} parsed`);
    for (const p of products) {
      const claimCount = p.key_claims ? p.key_claims.split('\n').length : 0;
      console.log(`           · ${p.name}  (${claimCount} key claims)`);
    }
  }

  const claimPath = resolve(source, '06-forbidden-claims.md');
  if (existsSync(claimPath)) {
    const claims = parseForbiddenClaims(await readFile(claimPath, 'utf8'));
    const strs = claims.filter((c) => !c.pattern).length;
    const rxs = claims.length - strs;
    console.log(`\nclaims     ✓ ${claims.length} parsed  (${strs} string, ${rxs} regex)`);
    for (const c of claims.slice(0, 8)) {
      console.log(`           · ${c.pattern ? `/${c.pattern}/` : c.phrase}`);
    }
    if (claims.length > 8) console.log(`           · …and ${claims.length - 8} more`);
  }

  const refPath = resolve(source, '07-reference-posts.md');
  if (existsSync(refPath)) {
    const refs = parseReferencePosts(await readFile(refPath, 'utf8'));
    const canonical = refs.filter((r) => r.is_canonical_example).length;
    console.log(`\nrefs       ✓ ${refs.length} parsed  (${canonical} canonical)`);
    const imageDir = resolve(source, 'reference-posts');
    for (const r of refs) {
      const imgPresent = existsSync(resolve(imageDir, r.image_filename)) ? '✓' : '✗ MISSING';
      console.log(
        `           ${imgPresent} ${r.image_filename}  ` +
          `[${r.hashtags.length} tags${r.is_canonical_example ? ', canonical' : ''}]`,
      );
    }
  }

  console.log('\nDry run complete. No DB writes performed.');
}

main().catch((err) => {
  console.error('\n✗ Seed failed:', err);
  process.exit(1);
});
