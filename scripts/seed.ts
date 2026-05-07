/**
 * Seed starter brand records for v1.
 * Run after migrations have been applied:
 *
 *   npm run seed
 *
 * Inserts ONLY the two starter brand rows (Sambucol CA, Promensil CA).
 * Brand knowledge, products, claims, and reference posts are seeded in Week 2.
 */

import { config as loadEnv } from 'dotenv';
import { resolve } from 'node:path';
import { createClient } from '@supabase/supabase-js';

loadEnv({ path: resolve(process.cwd(), '.env.local') });

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
  console.error(
    '✗ Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local',
  );
  console.error('  Copy .env.example to .env.local and fill in your Supabase project values.');
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

type SeedBrand = {
  slug: string;
  name: string;
  accent_color: string;
  ig_handle: string;
};

const STARTER_BRANDS: SeedBrand[] = [
  {
    slug: 'sambucol-ca',
    name: 'Sambucol Canada',
    accent_color: '#5B1D4F', // deep berry-purple
    ig_handle: '@sambucolcanada-tbd',
  },
  {
    slug: 'promensil-ca',
    name: 'Promensil Canada',
    accent_color: '#E0656A', // warm coral-pink
    ig_handle: '@promensilcanada-tbd',
  },
];

async function main() {
  console.log('Seeding starter brands…\n');

  for (const brand of STARTER_BRANDS) {
    const { data, error } = await supabase
      .from('brands')
      .upsert(brand, { onConflict: 'slug' })
      .select('id, slug, name')
      .single();

    if (error || !data) {
      console.error(`  ✗ ${brand.slug}: ${error?.message ?? 'no row returned'}`);
      process.exit(1);
    }
    console.log(`  ✓ ${data.name}  (${data.id})`);
  }

  console.log(
    '\nDone. Brand records seeded.\n' +
      '  Knowledge, products, claims, and reference posts seed in Week 2.\n' +
      '  IG handles are placeholders — replace once the real handles are confirmed.',
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
