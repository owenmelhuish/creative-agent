/**
 * Manual database types.
 * Mirrors SPEC-2.md §5. The full generated `Database` type (via
 * `supabase gen types`) lands once a project is linked.
 */

export type DocType = 'foundation' | 'voice' | 'audience' | 'visual_identity';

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

export type BrandKnowledge = {
  id: string;
  brand_id: string;
  doc_type: DocType;
  content: string;
  updated_at: string;
};

export type Product = {
  id: string;
  brand_id: string;
  name: string;
  description: string | null;
  key_claims: string | null;
};

export type ForbiddenClaim = {
  id: string;
  brand_id: string;
  phrase: string;
  pattern: string | null;
  reason: string | null;
};

export type ReferencePost = {
  id: string;
  brand_id: string;
  source: 'seeded' | 'approved';
  reference_image_url: string;
  on_image_headline: string | null;
  on_image_cta: string | null;
  caption: string;
  hashtags: string[];
  creative_direction: string | null;
  notes: string | null;
  is_canonical_example: boolean;
  created_at: string;
};

export type Database = {
  public: {
    Tables: {
      brands: {
        Row: Brand;
        Insert: {
          id?: string;
          slug: string;
          name: string;
          accent_color: string;
          ig_handle?: string | null;
          grid_composite_url?: string | null;
          grid_composite_updated_at?: string | null;
          created_at?: string;
        };
        Update: Partial<Brand>;
        Relationships: [];
      };
      brand_knowledge: {
        Row: BrandKnowledge;
        Insert: {
          id?: string;
          brand_id: string;
          doc_type: DocType;
          content: string;
          updated_at?: string;
        };
        Update: Partial<BrandKnowledge>;
        Relationships: [];
      };
      products: {
        Row: Product;
        Insert: {
          id?: string;
          brand_id: string;
          name: string;
          description?: string | null;
          key_claims?: string | null;
        };
        Update: Partial<Product>;
        Relationships: [];
      };
      forbidden_claims: {
        Row: ForbiddenClaim;
        Insert: {
          id?: string;
          brand_id: string;
          phrase: string;
          pattern?: string | null;
          reason?: string | null;
        };
        Update: Partial<ForbiddenClaim>;
        Relationships: [];
      };
      reference_posts: {
        Row: ReferencePost;
        Insert: {
          id?: string;
          brand_id: string;
          source: 'seeded' | 'approved';
          reference_image_url: string;
          on_image_headline?: string | null;
          on_image_cta?: string | null;
          caption: string;
          hashtags: string[];
          creative_direction?: string | null;
          notes?: string | null;
          is_canonical_example?: boolean;
          created_at?: string;
        };
        Update: Partial<ReferencePost>;
        Relationships: [];
      };
    };
    Views: Record<never, never>;
    Functions: Record<never, never>;
    Enums: Record<never, never>;
    CompositeTypes: Record<never, never>;
  };
};
