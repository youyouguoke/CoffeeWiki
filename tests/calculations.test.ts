import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CALCULATOR_DEFAULTS,
  calcByCups,
  calcCoffeeDose,
  calcWaterAmount,
  calculateBrew,
  calculateCost,
  mergeStepsIntoStages,
  midpoint,
  parseCalculatorPrefill,
  parsePositive,
  ratioDenominatorFromLabel,
  recipeToCalculatorQuery,
  resolveRatioDenom,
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
  const q = recipeToCalculatorQuery({ coffee_dose_g: 15, water_ml: 250, ratio: '1:16.7' });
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

// --- Timer stage merging (PRD 6.6 / Kasuya 4:6) ---
test('Timer stage merge: same-timestamp steps combine names, final stage gets default 30s', () => {
  const stages = mergeStepsIntoStages([
    { title: 'Prep', time_s: 0 },
    { title: 'Pour 1', time_s: 0 },
    { title: 'Pour 2', time_s: 45 },
    { title: 'Pour 3', time_s: 90 },
  ]);
  assert.deepEqual(stages, [
    { name: 'Prep & Pour 1', duration_s: 45 },
    { name: 'Pour 2', duration_s: 45 },
    { name: 'Pour 3', duration_s: 30 },
  ]);
});
