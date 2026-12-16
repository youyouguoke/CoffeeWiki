import { useMemo, useState } from 'react';
import { trackEvent } from '../../lib/analytics';
import {
  BREW_METHOD_PRESETS,
  generateBrewPlan,
  type BrewMethodKey,
  type StrengthPreference,
} from '../../lib/calculations';
import type { Recipe } from '../../lib/types';
import { fmtSeconds } from '../../lib/data';
import { METHOD_IMAGES } from '../../lib/images';

interface Props {
  recipes: Recipe[];
  timerKeys: string[];
}

const methodDefaultSlug: Record<BrewMethodKey, string> = {
  v60: 'hoffmann-ultimate-v60',
  chemex: 'stumptown-chemex',
  'french-press': 'hoffmann-ultimate-french-press',
  aeropress: 'hoffmann-ultimate-aeropress',
  espresso: 'stumptown-espresso',
  'cold-brew': 'counter-culture-cold-brew',
};

const fmtSecondsAdapter = (v: number | { min: number; max: number } | null | undefined) => fmtSeconds(v ?? null);

export default function BrewRecipeGenerator({ recipes, timerKeys }: Props) {
  const [methodKey, setMethodKey] = useState<BrewMethodKey>('v60');
  const [slug, setSlug] = useState(methodDefaultSlug.v60);
  const [coffee, setCoffee] = useState('20');
  const [strength, setStrength] = useState<StrengthPreference>('balanced');

  const methodRecipes = useMemo(() => {
    const preset = BREW_METHOD_PRESETS.find((m) => m.key === methodKey)!;
    return recipes.filter((r) => preset.recipePath === `/recipes/${r.method_path}/` || (methodKey === 'v60' && r.brewing_method === 'v60'));
  }, [methodKey, recipes]);

  const recipe = methodRecipes.find((r) => r.slug === slug) ?? methodRecipes[0] ?? recipes[0];
  const isEspresso = recipe.beverage_yield_g !== undefined;
  const isColdBrew = recipe.brewing_method === 'cold-brew';

  const onMethodChange = (key: BrewMethodKey) => {
    setMethodKey(key);
    setSlug(methodDefaultSlug[key]);
    setStrength('balanced');
  };

  const doseNum = Number(coffee);
  const plan = useMemo(
    () => (Number.isFinite(doseNum) && doseNum > 0 ? generateBrewPlan(recipe, doseNum, isColdBrew ? 'balanced' : strength, fmtSecondsAdapter) : null),
    [recipe, doseNum, strength, isColdBrew]
  );

  const img = METHOD_IMAGES[recipe.brewing_method];
  const canTimer = timerKeys.includes(recipe.slug);

  const strengthOptions: { key: StrengthPreference; label: string; hint: string }[] = [
    { key: 'balanced', label: 'Source recipe', hint: `Original ${recipe.ratio}` },
    { key: 'stronger', label: 'Stronger', hint: isEspresso ? '1:1.5 yield' : '1:15 ratio' },
    { key: 'lighter', label: 'Lighter', hint: isEspresso ? '1:2.0 yield' : '1:17 ratio' },
  ];

  return (
    <div className="grid lg:grid-cols-5 gap-gutter items-start">
      {/* Controls */}
      <div className="card p-space-lg lg:col-span-2 space-y-space-md">
        <div>
          <label htmlFor="gen-method" className="font-label-caps text-label-caps uppercase text-text-secondary block mb-2">Brew method</label>
          <select
            id="gen-method"
            value={methodKey}
            onChange={(e) => onMethodChange(e.target.value as BrewMethodKey)}
            className="input-field w-full"
          >
            {BREW_METHOD_PRESETS.map((m) => (
              <option key={m.key} value={m.key}>{m.label}</option>
            ))}
          </select>
        </div>

        {methodRecipes.length > 1 && (
          <div>
            <label htmlFor="gen-source" className="font-label-caps text-label-caps uppercase text-text-secondary block mb-2">Source recipe</label>
            <select
              id="gen-source"
              value={recipe.slug}
              onChange={(e) => setSlug(e.target.value)}
              className="input-field w-full"
            >
              {methodRecipes.map((r) => (
                <option key={r.slug} value={r.slug}>{r.title}</option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label htmlFor="gen-dose" className="font-label-caps text-label-caps uppercase text-text-secondary block mb-2">Coffee dose (g)</label>
          <input
            id="gen-dose"
            type="number"
            inputMode="decimal"
            min="1"
            max="500"
            step="0.5"
            value={coffee}
            onChange={(e) => setCoffee(e.target.value)}
            className="input-field w-full tnum"
          />
          <div className="flex flex-wrap gap-1.5 mt-2">
            {[15, 20, 30, 42].map((d) => (
              <button key={d} type="button" onClick={() => setCoffee(String(d))} className="chip !py-1 !px-2.5 text-xs hover:bg-surface-container-high">{d} g</button>
            ))}
          </div>
        </div>

        {isColdBrew ? (
          <p className="font-body-sm text-body-sm text-on-surface-variant bg-surface-container rounded-lg p-space-sm">
            Uses the source 1:8 concentrate ratio. Dilute to taste when serving.
          </p>
        ) : (
          <fieldset>
            <legend className="font-label-caps text-label-caps uppercase text-text-secondary mb-2">Strength preference</legend>
            <div className="grid grid-cols-3 gap-2">
              {strengthOptions.map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  aria-pressed={strength === opt.key}
                  onClick={() => {
                    setStrength(opt.key);
                    trackEvent('recipe_generator_use', { tool_name: 'brew_recipe_generator', method: methodKey, strength: opt.key });
                  }}
                  className={`p-space-sm rounded-lg border text-center transition-colors ${
                    strength === opt.key ? 'border-primary-container bg-primary-container text-surface-bright' : 'border-oat-milk hover:bg-surface-container'
                  }`}
                >
                  <span className="font-label-caps text-label-caps uppercase block">{opt.label}</span>
                  <span className={`font-label-mono-sm text-label-mono-sm block mt-0.5 ${strength === opt.key ? 'text-surface-bright/80' : 'text-text-muted'}`}>{opt.hint}</span>
                </button>
              ))}
            </div>
            <p className="font-label-mono-sm text-label-mono-sm text-text-muted mt-2 normal-case">
              Stronger / lighter ratios use the published <a href="/learn/coffee-to-water-ratio/" className="underline">ratio guide</a> bounds, not a new lab-tested recipe.
            </p>
          </fieldset>
        )}
      </div>

      {/* Plan output */}
      <div className="card overflow-hidden lg:col-span-3">
        {img && (
          <div className="h-36 overflow-hidden bg-surface-container">
            <img src={img.src} alt={img.alt} className="w-full h-full object-cover" width="1408" height="768" />
          </div>
        )}
        <div className="p-space-lg">
          <div className="flex items-start justify-between gap-space-sm mb-space-md">
            <div>
              <p className="font-label-mono-sm text-label-mono-sm uppercase tracking-wider text-caramel">{plan?.isSourceRatio ? 'Source-based plan' : 'Adjusted from source'}</p>
              <h2 className="font-headline-sm text-headline-sm text-roasted-bean mt-0.5">{recipe.title}</h2>
              <p className="font-body-sm text-body-sm text-text-muted mt-0.5">By {plan?.authorCredit}</p>
            </div>
          </div>

          {plan ? (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-space-md">
                <div className="bg-surface-container rounded-lg p-space-sm">
                  <p className="font-label-mono-sm text-label-mono-sm uppercase text-text-muted">Coffee</p>
                  <p className="font-headline-sm text-headline-sm tnum text-primary-container">{plan.coffeeG} g</p>
                </div>
                <div className="bg-surface-container rounded-lg p-space-sm">
                  <p className="font-label-mono-sm text-label-mono-sm uppercase text-text-muted">{isEspresso ? 'Yield' : 'Water'}</p>
                  <p className="font-headline-sm text-headline-sm tnum text-primary-container">{plan.waterG} g</p>
                </div>
                <div className="bg-surface-container rounded-lg p-space-sm">
                  <p className="font-label-mono-sm text-label-mono-sm uppercase text-text-muted">Ratio</p>
                  <p className="font-headline-sm text-headline-sm tnum text-primary-container">{plan.ratioLabel}</p>
                </div>
                <div className="bg-surface-container rounded-lg p-space-sm">
                  <p className="font-label-mono-sm text-label-mono-sm uppercase text-text-muted">{isEspresso ? 'Yield' : 'Est. cup'}</p>
                  <p className="font-headline-sm text-headline-sm tnum text-primary-container">{plan.estimatedYieldG !== null ? `≈ ${plan.estimatedYieldG} g` : '—'}</p>
                </div>
              </div>

              <dl className="grid sm:grid-cols-3 gap-3 border-y border-oat-milk py-space-md mb-space-md font-body-sm text-body-sm">
                <div><dt className="font-label-mono-sm text-label-mono-sm uppercase text-text-muted">Grind</dt><dd className="text-on-surface mt-0.5">{plan.grindSize}</dd></div>
                <div><dt className="font-label-mono-sm text-label-mono-sm uppercase text-text-muted">Water temp</dt><dd className="text-on-surface mt-0.5">{plan.waterTempLabel}</dd></div>
                <div><dt className="font-label-mono-sm text-label-mono-sm uppercase text-text-muted">Brew time</dt><dd className="text-on-surface mt-0.5">{plan.totalTimeLabel}</dd></div>
              </dl>

              {plan.steps.length > 0 && (
                <ol className="space-y-space-sm mb-space-md">
                  {plan.steps.map((s, i) => (
                    <li key={`${s.title}-${i}`} className="flex gap-space-sm font-body-sm text-body-sm text-on-surface-variant">
                      <span className="w-5 h-5 rounded-full bg-surface-container-high text-primary-container text-xs flex items-center justify-center shrink-0 tnum">{i + 1}</span>
                      <div>
                        <strong className="text-primary-container">{s.title}</strong>
                        {s.water_mass_g !== undefined && <span className="font-label-numeric text-label-numeric tnum text-secondary ml-2">→ {s.water_mass_g} g</span>}
                        {s.beverage_yield_g !== undefined && <span className="font-label-numeric text-label-numeric tnum text-secondary ml-2">→ {s.beverage_yield_g} g yield</span>}
                        <p className="mt-0.5 leading-relaxed">{s.instruction}</p>
                      </div>
                    </li>
                  ))}
                </ol>
              )}

              <p className="font-body-sm text-body-sm text-text-muted bg-oat-milk rounded-lg p-space-sm mb-space-md">
                {plan.isSourceRatio
                  ? `Uses the published source ratio (${plan.sourceRatio}).`
                  : `Ratio adjusted from source ${plan.sourceRatio} to ${plan.ratioLabel} within the published ratio-guide range. Step water targets are scaled proportionally; this adjustment has not been independently tested.`}
                {' '}Estimated cup assumes ~2 g water retained per 1 g grounds. Open the full recipe for sour/bitter/weak adjustments.
              </p>

              <div className="flex flex-wrap gap-2">
                <a href={`/tools/coffee-calculator/?${plan.calculatorQuery}`} className="btn-primary">Open in Calculator</a>
                {canTimer && (
                  <a href={`/tools/brew-timer/?preset=${plan.timerKey}`} className="btn-secondary">Start Brew Timer</a>
                )}
                <a href={plan.sourceRecipePath} className="btn-secondary">Full recipe &amp; notes</a>
              </div>
            </>
          ) : (
            <p className="font-body-md text-body-md text-text-secondary">Enter a coffee dose between 1 g and 1000 g to generate a plan.</p>
          )}
        </div>
      </div>
    </div>
  );
}
