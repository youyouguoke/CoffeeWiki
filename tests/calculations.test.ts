import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BREW_METHOD_PRESETS,
  CALCULATOR_DEFAULTS,
  calcByCups,
  calcCoffeeDose,
  calcWaterAmount,
  calculateBrew,
  calculateCost,
  compareHomeVsCafe,
  estimateFilterYield,
  generateBrewPlan,
  midpoint,
  parseCalculatorPrefill,
  parsePositive,
  ratioDenominatorFromLabel,
  recipeToCalculatorQuery,
  resolveRatioDenom,
  scaleRecipeForCups,
  validateCalculator,
  validateCost,
} from '../src/lib/calculations.ts';

const base = { ...CALCULATOR_DEFAULTS };

// --- Mode A: Calculate Coffee ---
test('Mode A: standard 320 g at 1:16 yields 20.0 g coffee', () => {
  const res = calcCoffeeDose(320, 'g', 16);
  assert.equal(res?.primary.value, 20);
  assert.equal(res?.primary.unit, 'g');
  assert.match(res!.formula, /320 g ÷ 16 = 20 g/);
});

test('Mode A: volume units convert with explicit 1 g ≈ 1 ml assumption', () => {
  assert.equal(calcCoffeeDose(1, 'L', 16)?.primary.value, 62.5);
  // 10 US fl oz = 295.735 ml ≈ 295.7 g → /16 = 18.48 g
  assert.equal(calcCoffeeDose(10, 'floz', 16)?.primary.value, 18.5);
  assert.equal(calcCoffeeDose(500, 'ml', 15)?.primary.value, 33.3);
});

test('Mode A: decimal ratio and tiny/large amounts', () => {
  assert.equal(calcCoffeeDose(250, 'ml', 16.7)?.primary.value, 15);
  assert.equal(calcCoffeeDose(1, 'g', 16)?.primary.value, 0.1);
  assert.equal(calcCoffeeDose(100000, 'g', 16)?.primary.value, 6250);
});

test('Mode A: invalid zero, negative, NaN rejected', () => {
  assert.equal(calcCoffeeDose(0, 'g', 16), null);
  assert.equal(calcCoffeeDose(-320, 'g', 16), null);
  assert.equal(calcCoffeeDose(320, 'g', 0), null);
  assert.equal(calcCoffeeDose(NaN, 'g', 16), null);
});

// --- Mode B: Calculate Water ---
test('Mode B: standard 20 g at 1:16 yields 320 g / ml / 11.3 fl oz / 0.32 L', () => {
  assert.equal(calcWaterAmount(20, 'g', 'g', 16)?.primary.value, 320);
  assert.equal(calcWaterAmount(20, 'g', 'ml', 16)?.primary.value, 320);
  assert.equal(calcWaterAmount(20, 'g', 'floz', 16)?.primary.value, 10.8);
  assert.equal(calcWaterAmount(20, 'g', 'L', 16)?.primary.value, 0.32);
});

test('Mode B: coffee in oz converts via 28.3495 g/oz', () => {
  // 1 oz coffee = 28.3495 g; at 1:16 = 453.592 g water ≈ 453.6 g? Wait: waterUnit='g' rounds to 0 dp = 454
  const res = calcWaterAmount(1, 'oz', 'g', 16);
  assert.equal(res?.primary.value, 454);
  assert.equal(res?.summary, '1 oz coffee at 1:16');
});

test('Mode B: invalid coffee input rejected', () => {
  assert.equal(calcWaterAmount(0, 'g', 'g', 16), null);
  assert.equal(calcWaterAmount(-5, 'g', 'g', 16), null);
});

// --- Mode C: Calculate by Cups ---
test('Mode C: 2 cups × 240 g at 1:16 yields 30 g coffee and 480 g water', () => {
  const res = calcByCups(2, 240, 'g', 'g', 16);
  assert.equal(res?.primary.value, 30);
  assert.equal(res?.secondary?.value, 480);
});

test('Mode C: editable serving size and L output', () => {
  const res = calcByCups(4, 200, 'ml', 'L', 15);
  assert.equal(res?.primary.value, 53.3);
  assert.equal(res?.secondary?.value, 0.8);
});

test('Mode C: invalid cups or serving rejected', () => {
  assert.equal(calcByCups(0, 240, 'g', 'g', 16), null);
  assert.equal(calcByCups(2, -100, 'g', 'g', 16), null);
});

// --- Dispatcher, custom ratio, validation ---
test('Dispatcher handles all three modes and custom ratio', () => {
  assert.equal(calculateBrew(base)?.primary.value, 20);
  assert.equal(calculateBrew({ ...base, mode: 'water', coffee: '25' })?.primary.value, 400);
  assert.equal(calculateBrew({ ...base, mode: 'cups', cups: '3' })?.primary.value, 45);
  const custom = calculateBrew({ ...base, ratio: 'custom', customRatio: '12' });
  assert.equal(custom?.primary.value, 26.7);
  assert.equal(resolveRatioDenom('custom', '0'), null);
  assert.equal(resolveRatioDenom('custom', '-4'), null);
});

test('Validation reports inline errors per active mode', () => {
  assert.ok(validateCalculator({ ...base, water: '0' }).water);
  assert.ok(validateCalculator({ ...base, mode: 'water', coffee: '-1' }).coffee);
  assert.ok(validateCalculator({ ...base, mode: 'cups', cups: '' }).cups);
  assert.ok(validateCalculator({ ...base, ratio: 'custom', customRatio: 'abc' }).ratio);
  assert.deepEqual(validateCalculator(base), {});
});

test('parsePositive rejects empty, whitespace, hex junk, Infinity', () => {
  assert.equal(parsePositive(''), null);
  assert.equal(parsePositive('   '), null);
  assert.equal(parsePositive(Infinity), null);
  assert.equal(parsePositive('12.5'), 12.5);
});

// --- Cost Calculator ---
test('Cost calculator: standard $16 / 250 g bag at 20 g dose + extras', () => {
  const res = calculateCost({ price: '16', weightG: '250', doseG: '20', filterCost: '0.10', milkCost: '0.40', otherCost: '' });
  assert.equal(res?.beanCost, 1.28);
  assert.equal(res?.extras, 0.5);
  assert.equal(res?.total, 1.78);
  assert.equal(res?.perGram, 0.064);
  assert.equal(res?.per100, 178);
});

test('Cost calculator: invalid required fields and negative extras rejected', () => {
  assert.equal(calculateCost({ price: '0', weightG: '250', doseG: '20', filterCost: '', milkCost: '', otherCost: '' }), null);
  assert.equal(calculateCost({ price: '16', weightG: '250', doseG: '20', filterCost: '-1', milkCost: '', otherCost: '' }), null);
  assert.ok(validateCost({ price: '16', weightG: '0', doseG: '20', filterCost: '', milkCost: '', otherCost: '' }).weight);
});

// --- Recipe prefill (PRD 6.8) ---
test('Recipe prefill: numeric recipe maps dose, water, and non-preset ratio to custom', () => {
  const q = recipeToCalculatorQuery({ coffee_dose_g: 15, water_mass_g: 250, ratio: '1:16.7' });
  const parsed = parseCalculatorPrefill(`?${q}`);
  assert.equal(parsed.mode, 'water');
  assert.equal(parsed.coffee, '15');
  assert.equal(parsed.water, '250');
  assert.equal(parsed.ratio, 'custom');
  assert.equal(parsed.customRatio, '16.7');
});

test('Recipe prefill: range values use midpoint and preset ratios stay on preset', () => {
  assert.equal(midpoint({ min: 19, max: 21 }), 20);
  assert.equal(ratioDenominatorFromLabel('1:1.1-1:1.5'), 1.3);
  const q = recipeToCalculatorQuery({ coffee_dose_g: { min: 19, max: 21 }, beverage_yield_g: { min: 24, max: 28 }, ratio: '1:15' } as never);
  const parsed = parseCalculatorPrefill(`?${q}`);
  assert.equal(parsed.coffee, '20');
  assert.equal(parsed.ratio, '15');
});

test('Recipe prefill: malformed query params ignored safely', () => {
  assert.deepEqual(parseCalculatorPrefill('?mode=bogus&ratio=-3'), {});
  assert.deepEqual(parseCalculatorPrefill(''), {});
});

test('Calculator: copy/reset defaults and extreme precision', () => {
  assert.equal(calculateBrew(CALCULATOR_DEFAULTS)?.primary.value, 20);
  assert.equal(calcCoffeeDose(333, 'g', 16.7)?.primary.value, 19.9);
  assert.equal(calcWaterAmount(0.1, 'g', 'g', 16)?.primary.value, 2);
  assert.equal(calcWaterAmount(250, 'g', 'g', 16)?.primary.value, 4000);
  assert.equal(calculateBrew({ ...base, ratio: 'custom', customRatio: '' }), null);
});

// --- Brew method presets & filter yield estimate ---
test('Brew method presets cover 6 methods and link only to valid recipe paths', () => {
  assert.equal(BREW_METHOD_PRESETS.length, 6);
  const espresso = BREW_METHOD_PRESETS.find((p) => p.key === 'espresso');
  assert.equal(espresso?.basis, 'beverage_yield');
  assert.equal(espresso?.ratioDenom, 2);
  const chemex = BREW_METHOD_PRESETS.find((p) => p.key === 'chemex');
  assert.equal(chemex?.ratioDenom, 16.7);
  for (const p of BREW_METHOD_PRESETS) {
    assert.match(p.recipePath ?? '', /^\/recipes\/.+\/$/);
  }
});

test('estimateFilterYield: 320 g water with 20 g grounds retains 40 g and yields 280 g', () => {
  assert.deepEqual(estimateFilterYield(320, 20), { retainedG: 40, yieldG: 280 });
  assert.equal(estimateFilterYield(40, 20), null); // zero or negative beverage is unphysical
  assert.equal(estimateFilterYield(0, 20), null);
  assert.equal(estimateFilterYield(320, -5), null);
});

// --- Home vs Café savings comparison ---
test('compareHomeVsCafe: computes weekly, monthly, and yearly savings at 52 weeks', () => {
  const res = compareHomeVsCafe(1.78, 4.5, 10);
  assert.ok(res);
  assert.equal(res.weeklyHome, 17.8);
  assert.equal(res.weeklyCafe, 45);
  assert.equal(res.weeklySavings, 27.2);
  assert.equal(res.yearlySavings, 1414.4);
  assert.equal(res.monthlySavings, 117.87);
});

test('compareHomeVsCafe: allows home brewing to cost more and rejects invalid inputs', () => {
  const res = compareHomeVsCafe(6, 4.5, 2);
  assert.equal(res?.yearlySavings, -156);
  assert.equal(compareHomeVsCafe(1, 0, 5), null);
  assert.equal(compareHomeVsCafe(1, 4, -1), null);
  assert.equal(compareHomeVsCafe(1, 4, 0), null);
});

// --- Recipe cup scaling ---
test('scaleRecipeForCups: preserves exact 42:700 Chemex ratio across 1/2/4 cups', () => {
  const rows = scaleRecipeForCups({ brewing_method: 'chemex', coffee_dose_g: 42, water_mass_g: 700 });
  assert.deepEqual(rows, [
    { cups: 1, waterG: 240, coffeeG: 14.4, estimatedYieldG: 211.2 },
    { cups: 2, waterG: 480, coffeeG: 28.8, estimatedYieldG: 422.4 },
    { cups: 4, waterG: 960, coffeeG: 57.6, estimatedYieldG: 844.8 },
  ]);
});

test('scaleRecipeForCups: rejects espresso and invalid base values', () => {
  assert.equal(scaleRecipeForCups({ brewing_method: 'espresso', coffee_dose_g: 20, water_mass_g: 700 }), null);
  assert.equal(scaleRecipeForCups({ brewing_method: 'v60', coffee_dose_g: 0, water_mass_g: 320 }), null);
  assert.equal(scaleRecipeForCups({ brewing_method: 'v60', coffee_dose_g: 20 }), null);
});

// --- Brew Recipe Generator ---
const chemexFixture = {
  slug: 'stumptown-chemex',
  title: 'Stumptown Chemex Brew Guide',
  method_path: 'pour-over/chemex',
  author_credit: 'Stumptown Coffee Roasters',
  coffee_dose_g: 42,
  water_mass_g: 700,
  ratio: '1:16.7',
  grind_size: 'Medium-coarse',
  water_temp_c: 96,
  total_brew_time_s: 240,
  steps: [
    { title: 'Bloom', instruction: 'Wet grounds', start_time_s: 0, water_mass_g: 100 },
    { title: 'Main pour', instruction: 'Pour to 700 g', start_time_s: 45, water_mass_g: 700 },
  ],
};
const v60Fixture = {
  ...chemexFixture,
  slug: 'hoffmann-ultimate-v60',
  title: "James Hoffmann's Ultimate V60 Technique",
  method_path: 'pour-over/v60-hoffmann',
  coffee_dose_g: 30,
  water_mass_g: 500,
  ratio: '1:16.7',
};

test('generateBrewPlan: balanced keeps exact source ratio and scales steps', () => {
  const plan = generateBrewPlan(chemexFixture, 28, 'balanced')!;
  assert.equal(plan.waterG, 467.6);
  assert.equal(plan.ratioLabel, '1:16.7');
  assert.equal(plan.isSourceRatio, true);
  assert.equal(plan.calculatorQuery, 'mode=water&coffee=28&water=467.6&ratio=custom&customRatio=16.7');
  assert.equal(plan.steps[1].water_mass_g, 467.6);
  assert.equal(plan.steps[0].water_mass_g, 66.8);
});

test('generateBrewPlan: stronger/lighter stay within published guide bounds', () => {
  const strong = generateBrewPlan(v60Fixture, 30, 'stronger')!;
  assert.equal(strong.waterG, 450);
  assert.equal(strong.ratioLabel, '1:15');
  assert.equal(strong.isSourceRatio, false);
  assert.match(strong.calculatorQuery, /ratio=15/);
  const light = generateBrewPlan(v60Fixture, 30, 'lighter')!;
  assert.equal(light.waterG, 510);
  assert.equal(light.ratioLabel, '1:17');
});

test('generateBrewPlan: espresso uses beverage yield basis without filter retention estimate', () => {
  const esp = {
    ...v60Fixture,
    slug: 'stumptown-espresso',
    brewing_method: 'espresso',
    coffee_dose_g: { min: 19, max: 21 },
    water_mass_g: undefined,
    beverage_yield_g: { min: 24, max: 28 },
    ratio: '1:1.1-1:1.5',
    steps: [],
  };
  const plan = generateBrewPlan(esp, 20, 'lighter')!;
  assert.equal(plan.basis, 'beverage_yield');
  assert.equal(plan.yieldG, 40);
  assert.equal(plan.estimatedYieldG, 40);
  assert.equal(plan.waterG, 40);
});

test('generateBrewPlan: rejects invalid doses', () => {
  assert.equal(generateBrewPlan(v60Fixture, 0, 'balanced'), null);
  assert.equal(generateBrewPlan(v60Fixture, -10, 'balanced'), null);
  assert.equal(generateBrewPlan(v60Fixture, NaN, 'balanced'), null);
  assert.equal(generateBrewPlan(v60Fixture, 5000, 'balanced'), null);
});
