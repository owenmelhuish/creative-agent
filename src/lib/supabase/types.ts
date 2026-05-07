/**
 * Manual database types for Week 1.
 * The full generated `Database` type (via `supabase gen types`) lands once a
 * project is linked. For now we model only what the app shell touches.
 */

export type Brand = {
  id: string;
  slug: string;
  name: string;
  accent_color: string;
  ig_handle: string | null;
  grid_composite_url: string | null;
  grid_composite_updated_at: string | null;
  created_at: string;
};

export type BrandInsert = {
  id?: string;
  slug: string;
  name: string;
  accent_color: string;
  ig_handle?: string | null;
  grid_composite_url?: string | null;
  grid_composite_updated_at?: string | null;
  created_at?: string;
};

export type Database = {
  public: {
    Tables: {
      brands: {
        Row: Brand;
        Insert: BrandInsert;
        Update: Partial<Brand>;
      };
    };
  };
};
