// Data gate for CoffeeWiki. Runs before build (prebuild).
// Enforces: valid JSON, required fields, unique slugs, source references,
// relationship targets, ratio consistency. Blocks deploy on P0 violations.
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'data');
const read = (f) => JSON.parse(readFileSync(join(root, f), 'utf8'));

const errors = [];
const warnings = [];

const RECIPE_TYPES = ['Source-Based', 'Independently Tested', 'Adapted from Source'];
const STATUS = ['Verified', 'Needs Review', 'To Verify', 'Draft', 'Rejected'];
const REL_TYPES = ['GROWN_IN', 'ASSOCIATED_WITH', 'PROCESSED_BY', 'APPLIED_TO', 'USES', 'REQUIRES', 'RELATED_TO', 'HAS_VARIATION', 'PRODUCES', 'COMPARED_WITH'];

const files = {
  recipes: 'recipes.json',
  origins: 'origins.json',
  varieties: 'varieties.json',
  processing: 'processing-methods.json',
  brewing: 'brewing-methods.json',
  equipment: 'equipment.json',
  flavors: 'flavors.json',
  learn: 'learn-guides.json',
  srcRecipes: 'sources-recipes.json',
  srcDb: 'sources-database.json',
  srcLearn: 'sources-learn.json',
};

for (const [k, f] of Object.entries(files)) {
  if (!existsSync(join(root, f))) errors.push(`missing data file: ${f}`);
}
if (errors.length) fail();

const recipes = read(files.recipes);
const entities = [
  ...read(files.origins), ...read(files.varieties), ...read(files.processing),
  ...read(files.brewing), ...read(files.equipment), ...read(files.flavors),
];
const learn = read(files.learn);
const sources = [...read(files.srcRecipes), ...read(files.srcDb), ...read(files.srcLearn)];
const sourceIds = new Set(sources.map((s) => s.source_id));
const entitySlugs = new Set(entities.map((e) => e.slug));

// sources
for (const s of sources) {
  if (!s.source_id || !s.source_name || !s.source_url || !s.access_date)
    errors.push(`source ${s.source_id ?? '?'}: missing id/name/url/access_date`);
  if (s.source_url && !/^https?:\/\//.test(s.source_url))
    errors.push(`source ${s.source_id}: url not http(s): ${s.source_url}`);
}

// recipes
const rSlugs = new Set();
const rPaths = new Set();
const mid = (v) => (typeof v === 'number' ? v : v && typeof v === 'object' ? (v.min + v.max) / 2 : null);
for (const r of recipes) {
  const at = `recipe ${r.slug ?? '?'}`;
  for (const f of ['id', 'slug', 'title', 'brewing_method', 'method_path', 'short_description', 'ratio', 'recipe_type', 'verification_status', 'author_credit'])
    if (!r[f]) errors.push(`${at}: missing ${f}`);
  if (rSlugs.has(r.slug)) errors.push(`${at}: duplicate slug`);
  rSlugs.add(r.slug);
  if (rPaths.has(r.method_path)) errors.push(`${at}: duplicate method_path ${r.method_path}`);
  rPaths.add(r.method_path);
  if (r.recipe_type && !RECIPE_TYPES.includes(r.recipe_type)) errors.push(`${at}: bad recipe_type ${r.recipe_type}`);
  if (r.verification_status && !STATUS.includes(r.verification_status)) errors.push(`${at}: bad status ${r.verification_status}`);
  if (r.recipe_type === 'Independently Tested') errors.push(`${at}: 'Independently Tested' not allowed at launch`);
  if (!Array.isArray(r.steps) || r.steps.length === 0) errors.push(`${at}: no steps`);
  if (!Array.isArray(r.source_ids) || r.source_ids.length === 0) errors.push(`${at}: no sources`);
  for (const sid of r.source_ids ?? []) if (!sourceIds.has(sid)) errors.push(`${at}: unknown source_id ${sid}`);
  // ratio consistency: water(or yield)/dose should be within 5% of ratio denominator
  const d = mid(r.coffee_dose_g), w = mid(r.water_mass_g ?? r.beverage_yield_g);
  if (r.brewing_method === 'espresso') {
    if (!r.beverage_yield_g) errors.push(`${at}: espresso recipe must use beverage_yield_g`);
    if (r.water_mass_g) errors.push(`${at}: espresso recipe must not use water_mass_g (use beverage_yield_g)`);
  } else if (!r.water_mass_g) {
    errors.push(`${at}: missing water_mass_g`);
  }
  const m = /^1:(\d+(?:\.\d+)?)$/.exec(r.ratio ?? '');
  if (d && w && m) {
    const declared = parseFloat(m[1]);
    const actual = w / d;
    if (Math.abs(actual - declared) / declared > 0.05)
      errors.push(`${at}: ratio ${r.ratio} inconsistent with dose ${d}g / water ${w}g (actual 1:${actual.toFixed(1)})`);
  }
  if (r.original_water_value !== undefined && !r.original_water_unit)
    errors.push(`${at}: original_water_value requires original_water_unit`);
  // Timing semantics: explicit start/duration only, chronological, monotonic water
  let lastStart = -1, prevWater = 0;
  for (const s of r.steps ?? []) {
    if (s.water_ml !== undefined || s.time_s !== undefined)
      errors.push(`${at} step "${s.title}": legacy water_ml/time_s not allowed (use water_mass_g/start_time_s)`);
    if (s.start_time_s !== undefined) {
      if (!Number.isFinite(s.start_time_s) || s.start_time_s < 0) errors.push(`${at} step "${s.title}": negative start_time_s`);
      if (s.start_time_s < lastStart) errors.push(`${at} step "${s.title}": start_time_s out of chronological order`);
      lastStart = s.start_time_s;
    }
    if (s.duration_s !== undefined && (!Number.isFinite(s.duration_s) || s.duration_s <= 0))
      errors.push(`${at} step "${s.title}": duration_s must be > 0`);
    if (s.water_mass_g !== undefined) {
      if (s.water_mass_g < prevWater) errors.push(`${at} step "${s.title}": cumulative water_mass_g decreases`);
      prevWater = Math.max(prevWater, s.water_mass_g);
    }
    if (s.beverage_yield_g !== undefined && r.brewing_method !== 'espresso')
      errors.push(`${at} step "${s.title}": beverage_yield_g is espresso-only`);
    if (s.duration_options_s) {
      if (!Array.isArray(s.duration_options_s) || s.duration_options_s.some((x) => !Number.isFinite(x) || x <= 0))
        errors.push(`${at} step "${s.title}": invalid duration_options_s`);
      if (s.min_duration_s && Math.min(...s.duration_options_s) < s.min_duration_s)
        errors.push(`${at} step "${s.title}": option below min_duration_s`);
      if (s.max_duration_s && Math.max(...s.duration_options_s) > s.max_duration_s)
        errors.push(`${at} step "${s.title}": option above max_duration_s`);
    }
  }
}

// entities
const eKeys = new Set();
const tierOf = (sid) => sources.find((s) => s.source_id === sid)?.source_tier;
for (const e of entities) {
  const at = `entity ${e.slug ?? '?'}`;
  for (const f of ['id', 'entity_type', 'slug', 'name', 'description', 'verification_status', 'last_verified'])
    if (!e[f]) errors.push(`${at}: missing ${f}`);
  const key = `${e.entity_type}/${e.slug}`;
  if (eKeys.has(key)) errors.push(`${at}: duplicate slug within type`);
  eKeys.add(key);
  if (e.verification_status && !STATUS.includes(e.verification_status)) errors.push(`${at}: bad status`);
  // Editorial rule: Verified requires at least one non-secondary source on a key fact.
  if (e.verification_status === 'Verified') {
    const factTiers = (e.key_facts ?? []).flatMap((f) => (f.source_ids ?? []).map(tierOf));
    const entityTiers = (e.source_ids ?? []).map(tierOf);
    if (![...factTiers, ...entityTiers].some((t) => ['primary', 'academic', 'industry'].includes(t)))
      errors.push(`${at}: 'Verified' with only secondary-tier sources (downgrade to Needs Review or add a primary/academic/industry source)`);
    for (const f of e.key_facts ?? []) {
      if ((f.source_ids ?? []).length === 0) errors.push(`${at}: key fact "${(f.label ?? '').slice(0, 40)}" has no source`);
    }
  }
  // All sources must carry a valid tier.
  for (const sid of [...(e.source_ids ?? []), ...(e.key_facts ?? []).flatMap((f) => f.source_ids ?? [])]) {
    const t = tierOf(sid);
    if (t !== undefined && !['primary', 'academic', 'industry', 'professional', 'secondary'].includes(t))
      errors.push(`${at}: source ${sid} has invalid tier ${t}`);
  }
  if (!Array.isArray(e.key_facts) || e.key_facts.length < 2) warnings.push(`${at}: fewer than 2 key facts`);
  for (const f of e.key_facts ?? []) {
    if (f.source_ids?.length === 0) errors.push(`${at}: key fact "${(f.label ?? '').slice(0, 40)}" has no source`);
    if (f.value_type !== undefined) {
      if (!['Actual', 'Estimate', 'Forecast'].includes(f.value_type)) errors.push(`${at}: invalid value_type ${f.value_type}`);
      if (!f.period) errors.push(`${at}: key fact "${f.label}" has value_type without period`);
    }
  }
  for (const sid of e.source_ids ?? []) if (!sourceIds.has(sid)) errors.push(`${at}: unknown source_id ${sid}`);
  for (const rel of e.relationships ?? []) {
    if (!REL_TYPES.includes(rel.type)) errors.push(`${at}: bad relationship type ${rel.type}`);
    if (!entitySlugs.has(rel.target_slug)) errors.push(`${at}: relationship target missing: ${rel.target_slug}`);
  }
}

// learn
const gSlugs = new Set();
for (const g of learn) {
  const at = `guide ${g.slug ?? '?'}`;
  for (const f of ['slug', 'title', 'category', 'summary']) if (!g[f]) errors.push(`${at}: missing ${f}`);
  if (gSlugs.has(g.slug)) errors.push(`${at}: duplicate slug`);
  gSlugs.add(g.slug);
  for (const sid of g.source_ids ?? []) if (!sourceIds.has(sid)) errors.push(`${at}: unknown source_id ${sid}`);
  for (const ref of g.related_entities ?? []) {
    const slug = ref.split('/')[1];
    if (slug && !entitySlugs.has(slug)) warnings.push(`${at}: related entity not found: ${ref}`);
  }
}

function fail() {
  console.error('\n[data-gate] FAILED:');
  for (const e of errors) console.error('  P0:', e);
  process.exit(1);
}

console.log(`[data-gate] recipes=${recipes.length} entities=${entities.length} guides=${learn.length} sources=${sources.length}`);
if (warnings.length) for (const w of warnings) console.warn('  warn:', w);
if (errors.length) fail();
console.log('[data-gate] OK');
