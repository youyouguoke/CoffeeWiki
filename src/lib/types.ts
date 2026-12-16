// CoffeeWiki data contracts. All content data in src/data/*.json must match these shapes.
// Red lines (PRD): no fabricated data; unknown = "Not Specified" / "To Verify";
// every factual claim carries source_ids referencing src/data/sources.json.

export type VerificationStatus = 'Verified' | 'Needs Review' | 'To Verify' | 'Draft' | 'Rejected';
export type RecipeType = 'Source-Based' | 'Independently Tested' | 'Adapted from Source';
export type SourceType =
  | 'Academic Research'
  | 'Industry Organization'
  | 'Educational Institution'
  | 'Government or Public Institution'
  | 'Equipment Manufacturer'
  | 'Coffee Professional'
  | 'Independent Testing'
  | 'Other';

export type RelationshipType =
  | 'GROWN_IN'
  | 'ASSOCIATED_WITH'
  | 'PROCESSED_BY'
  | 'APPLIED_TO'
  | 'USES'
  | 'REQUIRES'
  | 'RELATED_TO'
  | 'HAS_VARIATION'
  | 'PRODUCES'
  | 'COMPARED_WITH';

export type SourceTier = 'primary' | 'academic' | 'industry' | 'professional' | 'secondary';

export interface Source {
  source_id: string; // e.g. "src-hoffmann-v60"
  source_name: string;
  publisher: string;
  source_url: string; // must be a real, verified URL
  source_type: SourceType;
  /** Source quality tier — primary: original/official publication; academic: research institution/journal;
   * industry: industry organization / manufacturer official docs; secondary: media/encyclopedic (cross-check only). */
  source_tier: SourceTier;
  publication_date: string | null; // ISO or null
  access_date: string; // ISO date the URL was actually fetched/verified
  applicable_topics: string[];
  reliability_notes: string;
}

export interface Range {
  min: number;
  max: number;
}

export type StatisticValueType = 'Actual' | 'Estimate' | 'Forecast';

export interface RecipeStep {
  title: string;
  instruction: string;
  /** Canonical cumulative water mass target (g) at the end of this step. */
  water_mass_g?: number;
  /** Cumulative beverage yield mass (g) — espresso only. */
  beverage_yield_g?: number;
  /** Explicit start timestamp in seconds from brew start, when stated by the source. */
  start_time_s?: number;
  /** Explicit stage duration in seconds, when stated by the source. Never inferred from narrative text. */
  duration_s?: number;
  /** Optional / configurable settling or wait stage bounds. */
  min_duration_s?: number;
  max_duration_s?: number;
  duration_options_s?: number[];
  is_optional?: boolean;
}

export interface Recipe {
  id: string;
  slug: string; // unique
  title: string;
  brewing_method: string; // brewing-methods entity slug, e.g. "v60"
  method_path: string; // route under /recipes/, e.g. "pour-over/v60"
  short_description: string;
  coffee_dose_g: Range | number;
  /** Canonical brew water mass (g) for filter/immersion methods. Omit for espresso. */
  water_mass_g?: Range | number;
  /** Original source water figure and unit when the source stated ml rather than g. */
  original_water_value?: Range | number;
  original_water_unit?: 'ml' | 'g';
  water_conversion_note?: string;
  /** Espresso only: final beverage mass in grams — brew ratio = dose : yield. */
  beverage_yield_g?: Range | number;
  ratio: string; // e.g. "1:16.5" — must match dose/water
  water_temp_c: Range | number | null;
  grind_size: string | null; // e.g. "Medium-fine" — may be a range string
  total_brew_time_s: Range | number | null;
  equipment: string[];
  steps: RecipeStep[];
  adjustment: { sour: string; bitter: string; weak: string }; // general guidance, clearly labeled
  recipe_type: RecipeType;
  verification_status: VerificationStatus;
  source_ids: string[];
  author_credit: string; // original author/publisher name
  notes: string | null;
  created_at: string;
  updated_at: string;
  language: 'en';
}

export interface KeyFact {
  label: string;
  value: string;
  source_ids: string[];
  /** Reporting period for time-bound statistics, e.g. "MY 2025/26". */
  period?: string;
  /** Whether the figure is an Actual, Estimate, or Forecast. */
  value_type?: StatisticValueType;
  /** Separate historical/superseded statistics from the current snapshot. */
  group?: 'current' | 'historical';
}

export interface Relationship {
  type: RelationshipType;
  target_slug: string; // entity slug
  note?: string;
}

export interface Entity {
  id: string;
  entity_type:
    | 'origin'
    | 'variety'
    | 'processing-method'
    | 'flavor'
    | 'brewing-method'
    | 'equipment';
  slug: string; // unique within type
  name: string;
  description: string; // 2-4 sentences, factual
  aliases: string[];
  key_facts: KeyFact[]; // >= 2 meaningful supported facts
  relationships: Relationship[];
  source_ids: string[];
  verification_status: VerificationStatus;
  last_verified: string; // ISO date
  created_at: string;
  updated_at: string;
  language: 'en';
}

export interface LearnSection {
  heading: string;
  body: string; // markdown-ish plain paragraphs, \n\n separated
}

export interface LearnGuide {
  slug: string;
  title: string;
  category: string; // e.g. "Brewing Fundamentals"
  summary: string;
  reading_minutes: number; // honest estimate from word count
  sections: LearnSection[];
  faq: { q: string; a: string }[];
  related_tools: string[]; // tool routes, e.g. "/tools/coffee-calculator/"
  related_entities: string[]; // "type/slug"
  related_guides: string[]; // learn slugs
  source_ids: string[];
  created_at: string;
  updated_at: string;
  language: 'en';
}
