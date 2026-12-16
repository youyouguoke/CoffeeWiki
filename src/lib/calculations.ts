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
  water_ml?: number | RangeLike;
  ratio: string;
}): string {
  const dose = midpoint(recipe.coffee_dose_g);
  const water = midpoint(recipe.water_ml);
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

export interface StageLike {
  title: string;
  time_s?: number;
}

/** Merge recipe steps that share the same start timestamp into a single timer stage. */
export function mergeStepsIntoStages(steps: StageLike[]): { name: string; duration_s: number }[] {
  const timed = steps.filter((s): s is { title: string; time_s: number } => typeof s.time_s === 'number' && s.time_s >= 0);
  const groups: { name: string; time_s: number }[] = [];
  for (const s of timed) {
    const last = groups[groups.length - 1];
    if (last && last.time_s === s.time_s) {
      last.name = `${last.name} & ${s.title}`;
    } else {
      groups.push({ name: s.title, time_s: s.time_s });
    }
  }
  return groups.map((g, i) => ({
    name: g.name,
    duration_s: i + 1 < groups.length ? Math.max(1, groups[i + 1].time_s - g.time_s) : 30,
  }));
}
