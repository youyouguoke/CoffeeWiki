// Pure, framework-free calculation logic for CoffeeWiki tools (PRD 6.1, 6.7, 6.8, 15.1).
// Water mass (g) is the canonical brewing unit. Volume units use the explicit
// approximation 1 g of water ≈ 1 ml (1 US fl oz = 29.5735 ml).

export type CalculatorMode = 'coffee' | 'water' | 'cups';
export type VolUnit = 'g' | 'ml' | 'L' | 'floz';
export type MassUnit = 'g' | 'oz';

export const ML_PER: Record<VolUnit, number> = { g: 1, ml: 1, L: 1000, floz: 29.5735 };
export const G_PER: Record<MassUnit, number> = { g: 1, oz: 28.3495 };
export const VOL_LABEL: Record<VolUnit, string> = { g: 'g', ml: 'ml', L: 'L', floz: 'US fl oz' };
export const MASS_LABEL: Record<MassUnit, string> = { g: 'g', oz: 'oz' };
export const RATIO_PRESETS = [15, 16, 17] as const;

export const CALCULATOR_DEFAULTS = {
  mode: 'coffee' as CalculatorMode,
  water: '320',
  waterUnit: 'g' as VolUnit,
  coffee: '20',
  coffeeUnit: 'g' as MassUnit,
  cups: '2',
  serving: '240',
  servingUnit: 'g' as VolUnit,
  ratio: '16',
  customRatio: '',
};

export interface RangeLike {
  min: number;
  max: number;
}

export function round(v: number, dp = 1): number {
  const f = 10 ** dp;
  return Math.round((v + Number.EPSILON) * f) / f;
}

/** Parse a finite number strictly greater than zero; otherwise null. */
export function parsePositive(raw: string | number | null | undefined): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  const v = typeof raw === 'number' ? raw : Number(raw);
  return Number.isFinite(v) && v > 0 ? v : null;
}

/** Parse a finite number >= 0; empty/null/undefined yields 0 (optional cost extras). */
export function parseNonNegativeOrZero(raw: string | number | null | undefined): number | null {
  if (raw === null || raw === undefined || raw === '') return 0;
  const v = typeof raw === 'number' ? raw : Number(raw);
  return Number.isFinite(v) && v >= 0 ? v : null;
}

function volDecimals(unit: VolUnit): number {
  return unit === 'L' ? 2 : unit === 'floz' ? 1 : 0;
}

export interface CalculatorInput {
  mode: CalculatorMode;
  water: string;
  waterUnit: VolUnit;
  coffee: string;
  coffeeUnit: MassUnit;
  cups: string;
  serving: string;
  servingUnit: VolUnit;
  ratio: string;
  customRatio: string;
}

export interface CalcValue {
  value: number;
  unit: string;
  label: string;
}

export interface CalcResult {
  primary: CalcValue;
  secondary?: CalcValue;
  summary: string;
  formula: string;
}

export function resolveRatioDenom(ratio: string, customRatio: string): number | null {
  return parsePositive(ratio === 'custom' ? customRatio : ratio);
}

export function validateCalculator(input: CalculatorInput): Record<string, string> {
  const errors: Record<string, string> = {};
  if (input.mode === 'coffee' && parsePositive(input.water) === null) {
    errors.water = 'Enter a water amount greater than zero.';
  }
  if (input.mode === 'water' && parsePositive(input.coffee) === null) {
    errors.coffee = 'Enter a coffee amount greater than zero.';
  }
  if (input.mode === 'cups') {
    if (parsePositive(input.cups) === null) errors.cups = 'Enter the number of cups (greater than zero).';
    if (parsePositive(input.serving) === null) errors.serving = 'Enter a serving size greater than zero.';
  }
  if (input.ratio === 'custom' && parsePositive(input.customRatio) === null) {
    errors.ratio = 'Enter a custom ratio denominator greater than zero (e.g. 16 for 1:16).';
  }
  return errors;
}

export function calcCoffeeDose(water: number, waterUnit: VolUnit, ratioDenom: number): CalcResult | null {
  if (parsePositive(water) === null || parsePositive(ratioDenom) === null) return null;
  const ml = water * ML_PER[waterUnit];
  const doseG = ml / ratioDenom;
  return {
    primary: { value: round(doseG, 1), unit: 'g', label: 'Coffee dose' },
    summary: `${round(water, 1)} ${VOL_LABEL[waterUnit]} water at 1:${ratioDenom}`,
    formula: waterUnit === 'g'
      ? `Coffee dose = ${round(water, 1)} g ÷ ${ratioDenom} = ${round(doseG, 1)} g`
      : `Coffee dose = ${round(water, 2)} ${VOL_LABEL[waterUnit]} ≈ ${round(ml, 0)} g water ÷ ${ratioDenom} = ${round(doseG, 1)} g`,
  };
}

export function calcWaterAmount(coffee: number, coffeeUnit: MassUnit, waterUnit: VolUnit, ratioDenom: number): CalcResult | null {
  if (parsePositive(coffee) === null || parsePositive(ratioDenom) === null) return null;
  const g = coffee * G_PER[coffeeUnit];
  const ml = g * ratioDenom;
  return {
    primary: { value: round(ml / ML_PER[waterUnit], volDecimals(waterUnit)), unit: VOL_LABEL[waterUnit], label: 'Water amount' },
    summary: `${round(coffee, 1)} ${MASS_LABEL[coffeeUnit]} coffee at 1:${ratioDenom}`,
    formula: waterUnit === 'g'
      ? `Water = ${round(g, 1)} g × ${ratioDenom} = ${round(ml, 0)} g`
      : `Water = ${round(g, 1)} g × ${ratioDenom} = ${round(ml, 0)} g ≈ ${round(ml / ML_PER[waterUnit], volDecimals(waterUnit))} ${VOL_LABEL[waterUnit]}`,
  };
}

export function calcByCups(cups: number, serving: number, servingUnit: VolUnit, outputUnit: VolUnit, ratioDenom: number): CalcResult | null {
  if (parsePositive(cups) === null || parsePositive(serving) === null || parsePositive(ratioDenom) === null) return null;
  const totalMl = cups * serving * ML_PER[servingUnit];
  const doseG = totalMl / ratioDenom;
  return {
    primary: { value: round(doseG, 1), unit: 'g', label: 'Total coffee dose' },
    secondary: { value: round(totalMl / ML_PER[outputUnit], volDecimals(outputUnit)), unit: VOL_LABEL[outputUnit], label: 'Total water' },
    summary: `${cups} cup${cups === 1 ? '' : 's'} × ${serving} ${VOL_LABEL[servingUnit]} at 1:${ratioDenom}`,
    formula: `Water = ${cups} × ${round(serving * ML_PER[servingUnit], 0)} g = ${round(totalMl, 0)} g · Coffee = ${round(totalMl, 0)} g ÷ ${ratioDenom} = ${round(doseG, 1)} g`,
  };
}

export function calculateBrew(input: CalculatorInput): CalcResult | null {
  const ratioDenom = resolveRatioDenom(input.ratio, input.customRatio);
  if (ratioDenom === null) return null;
  if (input.mode === 'coffee') {
    return calcCoffeeDose(Number(input.water), input.waterUnit, ratioDenom);
  }
  if (input.mode === 'water') {
    return calcWaterAmount(Number(input.coffee), input.coffeeUnit, input.waterUnit, ratioDenom);
  }
  return calcByCups(Number(input.cups), Number(input.serving), input.servingUnit, input.waterUnit, ratioDenom);
}

export interface CostInput {
  price: string;
  weightG: string;
  doseG: string;
  filterCost: string;
  milkCost: string;
  otherCost: string;
}

export interface CostResult {
  beanCost: number;
  extras: number;
  total: number;
  perGram: number;
  per100: number;
}

export function validateCost(input: CostInput): Record<string, string> {
  const errors: Record<string, string> = {};
  if (parsePositive(input.price) === null) errors.price = 'Enter the package price (greater than zero).';
  if (parsePositive(input.weightG) === null) errors.weight = 'Enter the package weight in grams (greater than zero).';
  if (parsePositive(input.doseG) === null) errors.dose = 'Enter the dose per brew in grams (greater than zero).';
  for (const [k, v] of [['filter', input.filterCost], ['milk', input.milkCost], ['other', input.otherCost]] as const) {
    if (v !== '' && parseNonNegativeOrZero(v) === null) errors[k] = 'Enter zero or a positive amount.';
  }
  return errors;
}

export function calculateCost(input: CostInput): CostResult | null {
  const p = parsePositive(input.price);
  const w = parsePositive(input.weightG);
  const d = parsePositive(input.doseG);
  const f = parseNonNegativeOrZero(input.filterCost);
  const m = parseNonNegativeOrZero(input.milkCost);
  const o = parseNonNegativeOrZero(input.otherCost);
  if (p === null || w === null || d === null || f === null || m === null || o === null) return null;
  const beanCost = (p / w) * d;
  const extras = f + m + o;
  return { beanCost, extras, total: beanCost + extras, perGram: p / w, per100: (beanCost + extras) * 100 };
}

export type BrewMethodKey = 'v60' | 'french-press' | 'aeropress' | 'chemex' | 'espresso' | 'cold-brew';

export interface BrewMethodPreset {
  key: BrewMethodKey;
  label: string;
  ratioDenom: number;
  /** Espresso ratios measure dose:beverage yield; others measure dose:brew water. */
  basis: 'brew_water' | 'beverage_yield';
  note: string;
  recipePath?: string;
}

/** Common starting points aligned with CoffeeWiki's published recipes — not universal standards. */
export const BREW_METHOD_PRESETS: BrewMethodPreset[] = [
  { key: 'v60', label: 'V60 / Pour Over', ratioDenom: 16, basis: 'brew_water', note: 'Common starting point; published V60 recipes range from 1:15 to 1:16.7.', recipePath: '/recipes/pour-over/v60-hoffmann/' },
  { key: 'french-press', label: 'French Press', ratioDenom: 15, basis: 'brew_water', note: 'Classic immersion starting point; Hoffmann’s Ultimate recipe uses 1:16.7.', recipePath: '/recipes/immersion/french-press/' },
  { key: 'aeropress', label: 'AeroPress', ratioDenom: 15, basis: 'brew_water', note: 'Flexible by recipe; Hoffmann’s Ultimate recipe uses 1:18.2.', recipePath: '/recipes/immersion/aeropress/' },
  { key: 'chemex', label: 'Chemex', ratioDenom: 16.7, basis: 'brew_water', note: 'Matches the Stumptown Chemex recipe (42 g coffee to 700 g water).', recipePath: '/recipes/pour-over/chemex/' },
  { key: 'espresso', label: 'Espresso (Yield)', ratioDenom: 2, basis: 'beverage_yield', note: 'Espresso ratios are dose : beverage yield, not brew water (e.g. 18 g → 36 g in the cup).', recipePath: '/recipes/espresso/stumptown/' },
  { key: 'cold-brew', label: 'Cold Brew (Conc.)', ratioDenom: 8, basis: 'brew_water', note: 'Matches the Counter Culture concentrate recipe (200 g coffee to 1600 g water); dilute to taste.', recipePath: '/recipes/cold-brew/counter-culture/' },
];

export interface CupSizePreset {
  label: string;
  value: number;
  unit: VolUnit;
}

export const CUP_SIZE_PRESETS: CupSizePreset[] = [
  { label: '5 fl oz', value: 5, unit: 'floz' },
  { label: '6 fl oz', value: 6, unit: 'floz' },
  { label: '8 fl oz', value: 8, unit: 'floz' },
  { label: '12 fl oz', value: 12, unit: 'floz' },
  { label: '240 g', value: 240, unit: 'g' },
];

/** Estimated dry-ground water retention in g per 1 g of coffee (common filter brewing approximation). */
export const FILTER_RETENTION_G_PER_G = 2;

export interface YieldEstimate {
  retainedG: number;
  yieldG: number;
}

/**
 * Rough filter-brew beverage yield estimate: brew water minus water retained by the grounds.
 * Not applicable to espresso (which already measures yield) or cold-brew concentrate.
 */
export function estimateFilterYield(waterG: number, coffeeG: number): YieldEstimate | null {
  if (parsePositive(waterG) === null || parsePositive(coffeeG) === null) return null;
  const retainedG = coffeeG * FILTER_RETENTION_G_PER_G;
  const yieldG = waterG - retainedG;
  if (yieldG <= 0) return null;
  return { retainedG: round(retainedG, 1), yieldG: round(yieldG, 1) };
}

export interface SavingsComparison {
  weeklyHome: number;
  weeklyCafe: number;
  weeklySavings: number;
  monthlySavings: number;
  yearlySavings: number;
  yearlyHome: number;
  yearlyCafe: number;
}

/** Compare home brewing vs buying at a café (52 weeks / 12 months). */
export function compareHomeVsCafe(homeCostPerCup: number, cafePricePerCup: number, cupsPerWeek: number): SavingsComparison | null {
  if (parseNonNegativeOrZero(homeCostPerCup) === null || parsePositive(cafePricePerCup) === null || parsePositive(cupsPerWeek) === null) return null;
  const weeklyHome = homeCostPerCup * cupsPerWeek;
  const weeklyCafe = cafePricePerCup * cupsPerWeek;
  const weeklySavings = weeklyCafe - weeklyHome;
  return {
    weeklyHome: round(weeklyHome, 2),
    weeklyCafe: round(weeklyCafe, 2),
    weeklySavings: round(weeklySavings, 2),
    monthlySavings: round(weeklySavings * 52 / 12, 2),
    yearlySavings: round(weeklySavings * 52, 2),
    yearlyHome: round(weeklyHome * 52, 2),
    yearlyCafe: round(weeklyCafe * 52, 2),
  };
}

export interface ScaledBatch {
  cups: number;
  waterG: number;
  coffeeG: number;
  estimatedYieldG: number | null;
}

/**
 * Scale a filter/immersion recipe by number of 240 g (8 fl oz) cups, preserving the
 * recipe's exact dose-to-water ratio (not the rounded label denominator).
 * Espresso is excluded because it scales by shots and measures dose:yield.
 */
export function scaleRecipeForCups(
  recipe: { brewing_method: string; coffee_dose_g: number | RangeLike; water_mass_g?: number | RangeLike },
  cupCounts: number[] = [1, 2, 4],
  cupSizeMl = 240
): ScaledBatch[] | null {
  if (recipe.brewing_method === 'espresso') return null;
  const baseDose = midpoint(recipe.coffee_dose_g);
  const baseWater = midpoint(recipe.water_mass_g);
  if (baseDose === null || baseWater === null || parsePositive(cupSizeMl) === null) return null;
  return cupCounts
    .filter((c) => Number.isInteger(c) && c > 0)
    .map((cups) => {
      const waterG = round(cups * cupSizeMl, 0);
      const coffeeG = round(waterG * (baseDose / baseWater), 1);
      const yieldEst = estimateFilterYield(waterG, coffeeG);
      return { cups, waterG, coffeeG, estimatedYieldG: yieldEst?.yieldG ?? null };
    });
}

/** Midpoint of a numeric or { min, max } recipe range. */
export function midpoint(v: number | RangeLike | null | undefined): number | null {
  if (v === null || v === undefined) return null;
  if (typeof v === 'number') return Number.isFinite(v) && v > 0 ? v : null;
  if (Number.isFinite(v.min) && Number.isFinite(v.max) && v.min > 0 && v.max >= v.min) {
    return round((v.min + v.max) / 2, 2);
  }
  return null;
}

/** Extract ratio denominator from strings like "1:16.7" or range ratios like "1:1.1-1:1.5". */
export function ratioDenominatorFromLabel(label: string): number | null {
  const m = label.match(/1\s*:\s*([\d.]+)(?:\s*-\s*1?\s*:?\s*([\d.]+))?/);
  if (!m) return null;
  const a = parseFloat(m[1]);
  if (m[2]) {
    const b = parseFloat(m[2]);
    return round((a + b) / 2, 2);
  }
  return parsePositive(a);
}

export interface PrefillPatch {
  mode?: CalculatorMode;
  water?: string;
  coffee?: string;
  ratio?: string;
  customRatio?: string;
  cups?: string;
  serving?: string;
}

/** Build calculator URL query params from a published recipe. */
export function recipeToCalculatorQuery(recipe: {
  coffee_dose_g: number | RangeLike;
  water_mass_g?: number | RangeLike;
  ratio: string;
}): string {
  const dose = midpoint(recipe.coffee_dose_g);
  const water = midpoint(recipe.water_mass_g);
  const denom = ratioDenominatorFromLabel(recipe.ratio);
  const params = new URLSearchParams();
  if (dose !== null) {
    params.set('mode', 'water');
    params.set('coffee', String(dose));
  }
  if (water !== null) params.set('water', String(water));
  if (denom !== null) {
    if (RATIO_PRESETS.includes(denom as 15 | 16 | 17)) {
      params.set('ratio', String(denom));
    } else {
      params.set('ratio', 'custom');
      params.set('customRatio', String(denom));
    }
  }
  return params.toString();
}

/** Parse URL query params into calculator state overrides (client-side prefill). */
export function parseCalculatorPrefill(search: string): PrefillPatch {
  const sp = new URLSearchParams(search);
  const patch: PrefillPatch = {};
  const mode = sp.get('mode');
  if (mode === 'coffee' || mode === 'water' || mode === 'cups') patch.mode = mode;
  for (const key of ['water', 'coffee', 'cups', 'serving'] as const) {
    const v = sp.get(key);
    if (v !== null && v !== '') patch[key] = v;
  }
  const customRatio = sp.get('customRatio');
  if (customRatio !== null && customRatio !== '') {
    patch.ratio = 'custom';
    patch.customRatio = customRatio;
  } else {
    const ratio = sp.get('ratio');
    if (ratio !== null && ratio !== '') {
      const n = Number(ratio);
      if ((RATIO_PRESETS as readonly number[]).includes(n)) {
        patch.ratio = String(n);
      } else if (n > 0) {
        patch.ratio = 'custom';
        patch.customRatio = String(n);
      }
    }
  }
  return patch;
}

export type StrengthPreference = 'balanced' | 'stronger' | 'lighter';

export interface BrewPlanStep {
  title: string;
  instruction: string;
  start_time_s?: number;
  duration_s?: number;
  water_mass_g?: number;
  beverage_yield_g?: number;
}

export interface BrewPlan {
  coffeeG: number;
  /** Canonical water mass (g) — for espresso this equals beverage yield mass. */
  waterG: number;
  yieldG: number | null;
  basis: 'brew_water' | 'beverage_yield';
  ratioDenom: number;
  ratioLabel: string;
  isSourceRatio: boolean;
  estimatedYieldG: number | null;
  sourceRatio: string;
  sourceRecipePath: string;
  sourceSlug: string;
  sourceTitle: string;
  authorCredit: string;
  grindSize: string;
  waterTempLabel: string;
  totalTimeLabel: string;
  steps: BrewPlanStep[];
  calculatorQuery: string;
  timerKey: string;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/**
 * Generate a custom brew plan from a published source recipe.
 * - "balanced" uses the exact source ratio midpoint.
 * - "stronger" / "lighter" stay inside published guide bounds: 1:15 / 1:17 for filter & immersion
 *   (Coffee-to-Water Ratio guide); 1:1.5 / 1:2.0 yield for espresso (Stumptown range / ratio guide).
 * Step cumulative water/yield targets scale proportionally with batch size. Never marks adjusted plans as Verified.
 */
export function generateBrewPlan(
  recipe: {
    slug: string;
    title: string;
    method_path: string;
    author_credit: string;
    coffee_dose_g: number | RangeLike;
    water_mass_g?: number | RangeLike;
    beverage_yield_g?: number | RangeLike;
    ratio: string;
    grind_size: string | null;
    water_temp_c: number | RangeLike | null;
    total_brew_time_s: number | RangeLike | null;
    steps: BrewPlanStep[];
  },
  coffeeG: number,
  strength: StrengthPreference,
  formatTime: (v: number | RangeLike | null | undefined) => string = (v) =>
    v === null || v === undefined ? 'Not Specified' : typeof v === 'number' ? `${Math.floor(v / 60)}:${String(Math.round(v % 60)).padStart(2, '0')}` : `${v.min}–${v.max}`
): BrewPlan | null {
  const dose = midpoint(recipe.coffee_dose_g);
  const sourceWater = midpoint(recipe.water_mass_g);
  const sourceYield = midpoint(recipe.beverage_yield_g);
  const sourceTotal = sourceWater ?? sourceYield;
  const sourceDenom = ratioDenominatorFromLabel(recipe.ratio) ?? (sourceTotal !== null && dose ? sourceTotal / dose : null);
  if (!dose || !sourceTotal || !sourceDenom || !Number.isFinite(coffeeG) || coffeeG <= 0 || coffeeG > 1000) return null;

  const basis: BrewPlan['basis'] = sourceYield !== null ? 'beverage_yield' : 'brew_water';
  let denom = sourceDenom;
  if (strength !== 'balanced') {
    if (basis === 'beverage_yield') {
      denom = strength === 'stronger' ? 1.5 : 2;
    } else {
      denom = strength === 'stronger' ? 15 : 17;
    }
  }
  const isSourceRatio = Math.abs(denom - sourceDenom) < 1e-9;
  const waterG = round1(coffeeG * denom);
  const scale = waterG / sourceTotal;
  const steps: BrewPlanStep[] = recipe.steps.map((s, idx) => {
    const next: BrewPlanStep = { title: s.title, instruction: s.instruction };
    if (s.start_time_s !== undefined) next.start_time_s = s.start_time_s;
    if (s.duration_s !== undefined) next.duration_s = s.duration_s;
    if (s.water_mass_g !== undefined) {
      next.water_mass_g = idx === recipe.steps.length - 1 && s.water_mass_g === sourceWater ? waterG : Math.min(waterG, round1(s.water_mass_g * scale));
    }
    if (s.beverage_yield_g !== undefined) {
      next.beverage_yield_g = Math.min(waterG, round1(s.beverage_yield_g * scale));
    }
    return next;
  });

  const params = new URLSearchParams();
  params.set('mode', 'water');
  params.set('coffee', String(coffeeG));
  params.set('water', String(waterG));
  if ((RATIO_PRESETS as readonly number[]).includes(denom)) {
    params.set('ratio', String(denom));
  } else {
    params.set('ratio', 'custom');
    params.set('customRatio', String(denom));
  }

  return {
    coffeeG,
    waterG,
    yieldG: basis === 'beverage_yield' ? waterG : null,
    basis,
    ratioDenom: denom,
    ratioLabel: `1:${Number.isInteger(denom) ? denom.toFixed(0) : denom}`,
    isSourceRatio,
    estimatedYieldG: basis === 'beverage_yield' ? waterG : estimateFilterYield(waterG, coffeeG)?.yieldG ?? null,
    sourceRatio: recipe.ratio,
    sourceRecipePath: `/recipes/${recipe.method_path}/`,
    sourceSlug: recipe.slug,
    sourceTitle: recipe.title,
    authorCredit: recipe.author_credit,
    grindSize: recipe.grind_size ?? 'See source recipe',
    waterTempLabel: recipe.water_temp_c === null ? 'See source recipe' : typeof recipe.water_temp_c === 'number' ? `${recipe.water_temp_c} °C` : `${recipe.water_temp_c.min}–${recipe.water_temp_c.max} °C`,
    totalTimeLabel: formatTime(recipe.total_brew_time_s),
    steps,
    calculatorQuery: params.toString(),
    timerKey: recipe.slug,
  };
}
