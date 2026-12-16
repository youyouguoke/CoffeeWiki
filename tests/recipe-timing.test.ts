import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildTimerPreset, recipeWaterDisplay, recipeTotalTimeLabel, validateTimerStages } from '../src/lib/recipe-timing.ts';
import type { Recipe } from '../src/lib/types.ts';

const recipes = JSON.parse(
  readFileSync(join(import.meta.dirname, '../src/data/recipes.json'), 'utf8')
) as Recipe[];
const bySlug = (slug: string) => recipes.find((r) => r.slug === slug)!;

test('All recipes with explicit stage timing produce valid timer presets in grams', () => {
  let count = 0;
  for (const r of recipes) {
    const preset = buildTimerPreset(r);
    if (!preset) continue;
    count++;
    assert.deepEqual(validateTimerStages(preset.stages), [], `${r.slug} must pass validation`);
    assert.ok(!JSON.stringify(preset).includes('water_ml'), `${r.slug} must not use water_ml`);
  }
  assert.ok(count >= 6, `expected >=6 timed recipes, got ${count}`);
});

test('French Press: 4-min steep + configurable 5/7/8-min settling with 9:00–12:00 range', () => {
  const r = bySlug('hoffmann-ultimate-french-press');
  const preset = buildTimerPreset(r)!;
  assert.equal(preset.stages.length, 2);
  assert.equal(preset.stages[0].duration_s, 240);
  assert.equal(preset.stages[0].water_g, 500);
  assert.deepEqual(preset.stages[1].duration_options_s, [300, 420, 480]);
  assert.equal(preset.stages[1].duration_s, 300);
  assert.equal(preset.stages[1].is_optional, true);
  assert.deepEqual(preset.completion_range_s, { min: 540, max: 720 });
  assert.equal(recipeTotalTimeLabel(r), '9:00–12:00');

  // Selecting 7m updates the settling stage while keeping the range model valid
  const sevenMin = preset.stages.map((s, i) => (i === 1 ? { ...s, duration_s: 420 } : s));
  assert.equal(sevenMin.reduce((a, s) => a + s.duration_s, 0), 660);
  assert.deepEqual(validateTimerStages(sevenMin), []);
});

test('Kasuya 4:6: same-timestamp prep merged, cumulative water in grams, exact 3:30 finish', () => {
  const preset = buildTimerPreset(bySlug('tetsu-kasuya-4-6'))!;
  assert.deepEqual(preset.stages.map((s) => s.duration_s), [45, 45, 40, 30, 50]);
  assert.deepEqual(preset.stages.map((s) => s.water_g), [50, 120, 180, 240, 300]);
  assert.equal(preset.stages.reduce((a, s) => a + s.duration_s, 0), 210);
});

test('Hario V60 & Stumptown Espresso: final targets attach without fake trailing durations', () => {
  const hario = buildTimerPreset(bySlug('hario-official-v60'))!;
  assert.equal(hario.stages.at(-1)!.water_g, 250);
  assert.equal(hario.stages.reduce((a, s) => a + s.duration_s, 0), 150);

  const espresso = buildTimerPreset(bySlug('stumptown-espresso'))!;
  for (const s of espresso.stages) assert.equal(s.water_g, undefined);
});

test('Water display: canonical grams + explicit ml source provenance for Kasuya & Hario', () => {
  const kasuya = recipeWaterDisplay(bySlug('tetsu-kasuya-4-6'))!;
  assert.equal(kasuya.massLabel, '300 g');
  assert.equal(kasuya.sourceLabel, 'Source: 300 ml');
  assert.match(kasuya.conversionNote!, /1 g\/ml/);

  const hoffmann = recipeWaterDisplay(bySlug('hoffmann-ultimate-v60'))!;
  assert.equal(hoffmann.massLabel, '500 g');
  assert.equal(hoffmann.sourceLabel, null);
});

test('Timer validation rejects zero/negative durations and decreasing cumulative water', () => {
  assert.ok(validateTimerStages([{ name: 'A', duration_s: 0 }]).length > 0);
  assert.ok(validateTimerStages([{ name: 'A', duration_s: -30 }]).length > 0);
  assert.ok(validateTimerStages([{ name: 'A', duration_s: 30, water_g: -5 }]).length > 0);
  assert.ok(
    validateTimerStages([
      { name: 'A', duration_s: 30, water_g: 120 },
      { name: 'B', duration_s: 30, water_g: 60 },
    ]).length > 0
  );
});

test('Untimed narrative steps never get invented timer durations', () => {
  const preset = buildTimerPreset(bySlug('hoffmann-ultimate-french-press'))!;
  // Step 2 (skim) has no duration and Step 4 (pour) is untimed -> only 2 timed stages exist.
  assert.equal(preset.stages.length, 2);
});
