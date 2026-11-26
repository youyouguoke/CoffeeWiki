import type { Entity, LearnGuide, Recipe, Source } from './types';

// Static JSON imports; scripts/validate-data.mjs enforces content presence
// and schema conformance before deploy.

import recipesJson from '../data/recipes.json';
import sourcesRecipes from '../data/sources-recipes.json';
import originsJson from '../data/origins.json';
import varietiesJson from '../data/varieties.json';
import processingJson from '../data/processing-methods.json';
import brewingMethodsJson from '../data/brewing-methods.json';
import equipmentJson from '../data/equipment.json';
import flavorsJson from '../data/flavors.json';
import sourcesDatabase from '../data/sources-database.json';
import learnGuidesJson from '../data/learn-guides.json';
import sourcesLearn from '../data/sources-learn.json';

export const recipes = recipesJson as unknown as Recipe[];
export const origins = originsJson as unknown as Entity[];
export const varieties = varietiesJson as unknown as Entity[];
export const processingMethods = processingJson as unknown as Entity[];
export const brewingMethods = brewingMethodsJson as unknown as Entity[];
export const equipment = equipmentJson as unknown as Entity[];
export const flavors = flavorsJson as unknown as Entity[];
export const learnGuides = learnGuidesJson as unknown as LearnGuide[];

const sourcesAll: Source[] = [
  ...(sourcesRecipes as unknown as Source[]),
  ...(sourcesDatabase as unknown as Source[]),
  ...(sourcesLearn as unknown as Source[]),
];
export const sourcesById = new Map(sourcesAll.map((s) => [s.source_id, s]));

export const entityTypes = [
  { key: 'origins', label: 'Origins', type: 'origin', data: origins, blurb: 'Coffee-growing countries, regions, and characteristics.', icon: 'public' },
  { key: 'varieties', label: 'Varieties', type: 'variety', data: varieties, blurb: 'Arabica varieties and other coffee species.', icon: 'potted_plant' },
  { key: 'processing-methods', label: 'Processing Methods', type: 'processing-method', data: processingMethods, blurb: 'Washed, natural, honey, and other processing approaches.', icon: 'water_drop' },
  { key: 'flavors', label: 'Flavors', type: 'flavor', data: flavors, blurb: 'Flavor characteristics and sensory terminology.', icon: 'aroma' },
  { key: 'brewing', label: 'Brewing', type: 'brewing-method', data: brewingMethods, blurb: 'Brewing methods, equipment, and extraction parameters.', icon: 'coffee' },
  { key: 'equipment', label: 'Equipment', type: 'equipment', data: equipment, blurb: 'Brewers, grinders, kettles, and scales.', icon: 'construction' },
] as const;

export function entityBySlug(typeKey: string, slug: string): Entity | undefined {
  const t = entityTypes.find((e) => e.key === typeKey);
  return t?.data.find((e) => e.slug === slug);
}

export function sourcesFor(ids: string[]): Source[] {
  return ids.map((id) => sourcesById.get(id)).filter((s): s is Source => s !== undefined);
}

/**
 * Effective verification status, enforcing the editorial rule:
 * "Verified" requires at least one Tier 1/2 source (primary, academic, or industry).
 * Records backed only by Tier 3/4 sources (professional media, encyclopedic)
 * render as "Needs Review" even if the data file says otherwise.
 */
export function effectiveStatus(e: Entity): Entity['verification_status'] {
  if (e.verification_status !== 'Verified') return e.verification_status;
  const tiers = (e.source_ids ?? [])
    .map((id) => sourcesById.get(id)?.source_tier)
    .filter((t): t is NonNullable<typeof t> => t !== undefined);
  const hasCoreTier = tiers.some((t) => t === 'primary' || t === 'academic' || t === 'industry');
  return hasCoreTier ? 'Verified' : 'Needs Review';
}

export function fmtRange(v: { min: number; max: number } | number | null, unit = ''): string {
  if (v === null || v === undefined) return 'Not Specified';
  if (typeof v === 'number') return `${v}${unit}`;
  return v.min === v.max ? `${v.min}${unit}` : `${v.min}–${v.max}${unit}`;
}

export function fmtSeconds(v: { min: number; max: number } | number | null): string {
  if (v === null || v === undefined) return 'Not Specified';
  const fmt = (s: number) => {
    const m = Math.floor(s / 60);
    const sec = Math.round(s % 60);
    return `${m}:${String(sec).padStart(2, '0')}`;
  };
  if (typeof v === 'number') return fmt(v);
  return v.min === v.max ? fmt(v.min) : `${fmt(v.min)}–${fmt(v.max)}`;
}

export const methodLabels: Record<string, string> = {
  'pour-over': 'Pour Over',
  immersion: 'Immersion',
  'french-press': 'French Press',
  aeropress: 'AeroPress',
  espresso: 'Espresso',
  'cold-brew': 'Cold Brew',
};
