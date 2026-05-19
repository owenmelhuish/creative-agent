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

export type Pipeline = 'ideation' | 'copywriting';

export type SessionStage =
  | 'intake'
  | 'clarifying'
  | 'generating'
  | 'reviewing'
  | 'decided'
  | 'scheduled';

export type IntakeData = {
  product_id?: string | null;
  on_image_headline?: string | null;
  on_image_cta?: string | null;
  campaign_objective?: string | null;
  additional_context?: string | null;
  // Ideation fields (Week 4):
  campaign_theme?: string | null;
  specific_moment?: string | null;
  // Phase B fields:
  tone_notes?: string | null;
  lean_into_reference_ids?: string[] | null;
  planned_for_date?: string | null; // YYYY-MM-DD
};

export type GeneratedCard = {
  position: 'a' | 'b';
  caption: string;
  hashtags: string[];
  rationale: string;
  creative_direction?: string | null;
  on_image?: { headline: string; cta: string } | null;
  compliance_violations?: string[];
};

export type SessionDecision = 'card_a' | 'card_b' | 'both_rejected';

export type Session = {
  id: string;
  brand_id: string;
  pipeline: Pipeline;
  stage: SessionStage;
  intake_data: IntakeData;
  reference_image_url: string | null;
  clarifying_chat: Array<{ role: 'agent' | 'operator'; content: string }> | null;
  generated_cards: GeneratedCard[] | null;
  decision: SessionDecision | null;
  rejection_reasons: { a?: string; b?: string } | null;
  created_at: string;
  updated_at: string;
};

export type ApprovedPost = {
  id: string;
  brand_id: string;
  session_id: string | null;
  card_data: GeneratedCard;
  reference_image_url: string | null;
  scheduled_for: string;
  scheduled_time: string | null;
  created_at: string;
};

export type CardDecision = {
  id: string;
  session_id: string;
  brand_id: string | null;
  pipeline: Pipeline;
  card_position: 'a' | 'b';
  card_content: GeneratedCard;
  decision: 'accepted' | 'rejected';
  rejection_reason: string | null;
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
      sessions: {
        Row: Session;
        Insert: {
          id?: string;
          brand_id: string;
          pipeline: Pipeline;
          stage: SessionStage;
          intake_data: IntakeData;
          reference_image_url?: string | null;
          clarifying_chat?: Session['clarifying_chat'];
          generated_cards?: GeneratedCard[] | null;
          decision?: SessionDecision | null;
          rejection_reasons?: Session['rejection_reasons'];
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          stage?: SessionStage;
          intake_data?: IntakeData;
          reference_image_url?: string | null;
          clarifying_chat?: Session['clarifying_chat'];
          generated_cards?: GeneratedCard[] | null;
          decision?: SessionDecision | null;
          rejection_reasons?: Session['rejection_reasons'];
          updated_at?: string;
        };
        Relationships: [];
      };
      approved_posts: {
        Row: ApprovedPost;
        Insert: {
          id?: string;
          brand_id: string;
          session_id?: string | null;
          card_data: GeneratedCard;
          reference_image_url?: string | null;
          scheduled_for: string;
          scheduled_time?: string | null;
          created_at?: string;
        };
        Update: Partial<ApprovedPost>;
        Relationships: [];
      };
      card_decisions: {
        Row: CardDecision;
        Insert: {
          id?: string;
          session_id: string;
          brand_id?: string | null;
          pipeline: Pipeline;
          card_position: 'a' | 'b';
          card_content: GeneratedCard;
          decision: 'accepted' | 'rejected';
          rejection_reason?: string | null;
          created_at?: string;
        };
        Update: Partial<CardDecision>;
        Relationships: [];
      };
    };
    Views: Record<never, never>;
    Functions: Record<never, never>;
    Enums: Record<never, never>;
    CompositeTypes: Record<never, never>;
  };
};
