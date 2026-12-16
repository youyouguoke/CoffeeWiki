import { useEffect, useMemo, useState } from 'react';
import { trackEvent } from '../../lib/analytics';
import {
  BREW_METHOD_PRESETS,
  CALCULATOR_DEFAULTS,
  CUP_SIZE_PRESETS,
  MASS_LABEL,
  RATIO_PRESETS,
  VOL_LABEL,
  calculateBrew,
  estimateFilterYield,
  parseCalculatorPrefill,
  resolveRatioDenom,
  validateCalculator,
  type BrewMethodKey,
  type CalculatorMode,
  type MassUnit,
  type VolUnit,
} from '../../lib/calculations';

export default function CoffeeCalculator({ compact = false }: { compact?: boolean }) {
  const [mode, setMode] = useState<CalculatorMode>(CALCULATOR_DEFAULTS.mode);
  const [water, setWater] = useState(CALCULATOR_DEFAULTS.water);
  const [waterUnit, setWaterUnit] = useState<VolUnit>(CALCULATOR_DEFAULTS.waterUnit);
  const [coffee, setCoffee] = useState(CALCULATOR_DEFAULTS.coffee);
  const [coffeeUnit, setCoffeeUnit] = useState<MassUnit>(CALCULATOR_DEFAULTS.coffeeUnit);
  const [cups, setCups] = useState(CALCULATOR_DEFAULTS.cups);
  const [serving, setServing] = useState(CALCULATOR_DEFAULTS.serving);
  const [servingUnit, setServingUnit] = useState<VolUnit>(CALCULATOR_DEFAULTS.servingUnit);
  const [ratio, setRatio] = useState(CALCULATOR_DEFAULTS.ratio);
  const [customRatio, setCustomRatio] = useState(CALCULATOR_DEFAULTS.customRatio);
  const [methodKey, setMethodKey] = useState<BrewMethodKey | 'custom'>('v60');
  const [copied, setCopied] = useState(false);
  const [touched, setTouched] = useState(false);
  const [prefilled, setPrefilled] = useState(false);

  // Apply recipe prefill from ?mode=...&coffee=...&ratio=... (client-only to avoid SSR mismatch)
  useEffect(() => {
    const patch = parseCalculatorPrefill(window.location.search);
    if (Object.keys(patch).length === 0) return;
    if (patch.mode) setMode(patch.mode);
    if (patch.water !== undefined) setWater(patch.water);
    if (patch.coffee !== undefined) setCoffee(patch.coffee);
    if (patch.cups !== undefined) setCups(patch.cups);
    if (patch.serving !== undefined) setServing(patch.serving);
    if (patch.ratio !== undefined) setRatio(patch.ratio);
    if (patch.customRatio !== undefined) setCustomRatio(patch.customRatio);
    setMethodKey('custom');
    setPrefilled(true);
  }, []);

  const input = { mode, water, waterUnit, coffee, coffeeUnit, cups, serving, servingUnit, ratio, customRatio };
  const ratioDenom = resolveRatioDenom(ratio, customRatio);
  const errors = touched ? validateCalculator(input) : {};
  const result = useMemo(() => calculateBrew(input), [mode, water, waterUnit, coffee, coffeeUnit, cups, serving, servingUnit, ratio, customRatio]);

  const activeMethod = BREW_METHOD_PRESETS.find((m) => m.key === methodKey);
  const valid = result !== null && Object.keys(errors).length === 0;

  // Derived water (g) and coffee (g) for the optional filter yield estimate.
  const filterYield = useMemo(() => {
    if (!valid || !ratioDenom || activeMethod?.basis === 'beverage_yield' || activeMethod?.key === 'cold-brew') return null;
    if (!activeMethod && ratioDenom < 10) return null; // custom espresso-like ratios: skip filter yield note
    if (mode === 'coffee') {
      const wMl = Number(water) * ({ g: 1, ml: 1, L: 1000, floz: 29.5735 }[waterUnit]);
      return estimateFilterYield(wMl, wMl / ratioDenom);
    }
    if (mode === 'water') {
      const g = Number(coffee) * (coffeeUnit === 'oz' ? 28.3495 : 1);
      return estimateFilterYield(g * ratioDenom, g);
    }
    const totalMl = Number(cups) * Number(serving) * ({ g: 1, ml: 1, L: 1000, floz: 29.5735 }[servingUnit]);
    return estimateFilterYield(totalMl, totalMl / ratioDenom);
  }, [valid, ratioDenom, activeMethod, mode, water, waterUnit, coffee, coffeeUnit, cups, serving, servingUnit]);

  const applyMethod = (key: BrewMethodKey) => {
    const preset = BREW_METHOD_PRESETS.find((m) => m.key === key);
    if (!preset) return;
    setMethodKey(key);
    if (RATIO_PRESETS.includes(preset.ratioDenom as 15 | 16 | 17)) {
      setRatio(String(preset.ratioDenom));
      setCustomRatio('');
    } else {
      setRatio('custom');
      setCustomRatio(String(preset.ratioDenom));
    }
    trackEvent('calculator_use', { tool_name: 'coffee_calculator', mode: 'method_preset', input_unit: key, output_unit: String(preset.ratioDenom), is_valid: true });
  };

  const onCalculate = () => {
    setTouched(true);
    trackEvent('calculator_use', {
      tool_name: 'coffee_calculator',
      mode,
      input_unit: mode === 'water' ? coffeeUnit : mode === 'cups' ? servingUnit : waterUnit,
      output_unit: result?.primary.unit ?? '',
      is_valid: valid,
    });
  };

  const copyResult = async () => {
    if (!result) return;
    const text = `${result.primary.label}: ${result.primary.value} ${result.primary.unit}${'secondary' in result && result.secondary ? ` · ${result.secondary.label}: ${result.secondary.value} ${result.secondary.unit}` : ''} (${result.summary})`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard unavailable — no-op */
    }
  };

  const reset = () => {
    setWater(CALCULATOR_DEFAULTS.water); setWaterUnit(CALCULATOR_DEFAULTS.waterUnit); setCoffee(CALCULATOR_DEFAULTS.coffee); setCoffeeUnit(CALCULATOR_DEFAULTS.coffeeUnit);
    setCups(CALCULATOR_DEFAULTS.cups); setServing(CALCULATOR_DEFAULTS.serving); setServingUnit(CALCULATOR_DEFAULTS.servingUnit);
    setRatio(CALCULATOR_DEFAULTS.ratio); setCustomRatio(CALCULATOR_DEFAULTS.customRatio); setMethodKey('v60'); setTouched(false); setCopied(false); setPrefilled(false);
  };

  const modes: { key: CalculatorMode; label: string }[] = [
    { key: 'coffee', label: 'Calculate Coffee' },
    { key: 'water', label: 'Calculate Water' },
    { key: 'cups', label: 'Calculate by Cups' },
  ];

  const inputCls = (err?: string) =>
    `input-field tnum ${err ? 'border-error ring-2 ring-error/20' : ''}`;

  return (
    <div className="card overflow-hidden">
      {/* Mode segmented control */}
      <div role="tablist" aria-label="Calculation mode" className="flex flex-wrap gap-1 bg-surface-container p-1 rounded-t-xl">
        {modes.map((m) => (
          <button
            key={m.key}
            role="tab"
            aria-selected={mode === m.key}
            onClick={() => { setMode(m.key); setTouched(false); }}
            className={`flex-1 min-w-[120px] min-h-[44px] px-4 rounded-lg font-label-caps text-label-caps uppercase tracking-wider transition-colors ${
              mode === m.key ? 'bg-primary-container text-surface-bright' : 'text-on-surface-variant hover:bg-surface-container-high'
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      <div className={compact ? '' : 'grid grid-cols-1 lg:grid-cols-2'}>
        {/* Inputs */}
        <div className="p-space-lg space-y-space-md">
          {prefilled && (
            <p className="rounded-lg bg-crema/30 border border-crema px-3 py-2 font-body-sm text-body-sm text-roasted-bean">
              Recipe parameters loaded — adjust any value to recalculate.
            </p>
          )}

          {/* Brew method preset selector */}
          <div>
            <span className="block font-label-caps text-label-caps uppercase tracking-wider text-roasted-bean mb-1">Brew method starting point</span>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Brew method preset">
              {BREW_METHOD_PRESETS.map((m) => (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => applyMethod(m.key)}
                  aria-pressed={methodKey === m.key}
                  className={`min-h-[36px] px-3 rounded-lg border font-body-sm text-body-sm transition-colors ${
                    methodKey === m.key ? 'border-caramel bg-crema/30 text-roasted-bean' : 'border-border-warm bg-surface-container-lowest text-on-surface-variant hover:border-caramel'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
            {activeMethod && (
              <p className="mt-1.5 font-body-sm text-body-sm text-text-muted">
                {activeMethod.note}{' '}
                {activeMethod.recipePath && (
                  <a href={activeMethod.recipePath} className="text-secondary hover:text-primary-container underline underline-offset-2">View recipe</a>
                )}
              </p>
            )}
          </div>

          {mode === 'coffee' && (
            <div>
              <label htmlFor="cc-water" className="block font-label-caps text-label-caps uppercase tracking-wider text-roasted-bean mb-1">
                {activeMethod?.basis === 'beverage_yield' ? 'Beverage yield in cup' : 'Water amount'}
              </label>
              <div className="flex gap-2">
                <input id="cc-water" type="number" min="0" step="any" inputMode="decimal" value={water}
                  onChange={(e) => setWater(e.target.value)} onBlur={() => setTouched(true)}
                  className={inputCls(errors.water)} aria-invalid={!!errors.water} aria-describedby={errors.water ? 'cc-water-err' : undefined} />
                <select aria-label="Water unit" value={waterUnit} onChange={(e) => setWaterUnit(e.target.value as VolUnit)} className="input-field w-28">
                  {Object.entries(VOL_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                </select>
              </div>
              {errors.water && <p id="cc-water-err" role="alert" className="mt-1 font-body-sm text-body-sm text-error">{errors.water}</p>}
            </div>
          )}

          {mode === 'water' && (
            <div>
              <label htmlFor="cc-coffee" className="block font-label-caps text-label-caps uppercase tracking-wider text-roasted-bean mb-1">Coffee amount</label>
              <div className="flex gap-2">
                <input id="cc-coffee" type="number" min="0" step="any" inputMode="decimal" value={coffee}
                  onChange={(e) => setCoffee(e.target.value)} onBlur={() => setTouched(true)}
                  className={inputCls(errors.coffee)} aria-invalid={!!errors.coffee} aria-describedby={errors.coffee ? 'cc-coffee-err' : undefined} />
                <select aria-label="Coffee unit" value={coffeeUnit} onChange={(e) => setCoffeeUnit(e.target.value as MassUnit)} className="input-field w-28">
                  {Object.entries(MASS_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                </select>
              </div>
              {errors.coffee && <p id="cc-coffee-err" role="alert" className="mt-1 font-body-sm text-body-sm text-error">{errors.coffee}</p>}
              <div className="mt-space-md">
                <label htmlFor="cc-outunit" className="block font-label-caps text-label-caps uppercase tracking-wider text-roasted-bean mb-1">
                  {activeMethod?.basis === 'beverage_yield' ? 'Output unit (beverage yield)' : 'Output unit'}
                </label>
                <select id="cc-outunit" value={waterUnit} onChange={(e) => setWaterUnit(e.target.value as VolUnit)} className="input-field">
                  {Object.entries(VOL_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                </select>
              </div>
            </div>
          )}

          {mode === 'cups' && (
            <>
              <div>
                <label htmlFor="cc-cups" className="block font-label-caps text-label-caps uppercase tracking-wider text-roasted-bean mb-1">Number of cups</label>
                <input id="cc-cups" type="number" min="0" step="1" inputMode="numeric" value={cups}
                  onChange={(e) => setCups(e.target.value)} onBlur={() => setTouched(true)}
                  className={inputCls(errors.cups)} aria-invalid={!!errors.cups} aria-describedby={errors.cups ? 'cc-cups-err' : undefined} />
                {errors.cups && <p id="cc-cups-err" role="alert" className="mt-1 font-body-sm text-body-sm text-error">{errors.cups}</p>}
              </div>
              <div>
                <label htmlFor="cc-serving" className="block font-label-caps text-label-caps uppercase tracking-wider text-roasted-bean mb-1">Serving size per cup</label>
                <div className="flex gap-2">
                  <input id="cc-serving" type="number" min="0" step="any" inputMode="decimal" value={serving}
                    onChange={(e) => setServing(e.target.value)} onBlur={() => setTouched(true)}
                    className={inputCls(errors.serving)} aria-invalid={!!errors.serving} aria-describedby={errors.serving ? 'cc-serving-err' : undefined} />
                  <select aria-label="Serving unit" value={servingUnit} onChange={(e) => setServingUnit(e.target.value as VolUnit)} className="input-field w-28">
                    {Object.entries(VOL_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                  </select>
                </div>
                <div className="mt-1.5 flex flex-wrap gap-1.5" role="group" aria-label="Quick serving size">
                  {CUP_SIZE_PRESETS.map((c) => (
                    <button
                      key={c.label}
                      type="button"
                      onClick={() => { setServing(String(c.value)); setServingUnit(c.unit); }}
                      aria-pressed={serving === String(c.value) && servingUnit === c.unit}
                      className={`min-h-[32px] px-2.5 rounded-md border font-label-mono-sm text-label-mono-sm tnum transition-colors ${
                        serving === String(c.value) && servingUnit === c.unit ? 'border-caramel bg-crema/30 text-roasted-bean' : 'border-border-warm bg-surface-container-lowest text-text-secondary hover:border-caramel'
                      }`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
                {errors.serving && <p id="cc-serving-err" role="alert" className="mt-1 font-body-sm text-body-sm text-error">{errors.serving}</p>}
              </div>
            </>
          )}

          {/* Ratio */}
          <fieldset>
            <legend className="font-label-caps text-label-caps uppercase tracking-wider text-roasted-bean mb-1">
              {activeMethod?.basis === 'beverage_yield' ? 'Coffee-to-yield ratio' : 'Coffee-to-water ratio'}
            </legend>
            <div className="flex flex-wrap gap-2" role="radiogroup">
              {RATIO_PRESETS.map((r) => (
                <button key={r} type="button" role="radio" aria-checked={ratio === String(r)}
                  onClick={() => { setRatio(String(r)); setMethodKey('custom'); }}
                  className={`min-h-[44px] px-4 rounded-lg border font-label-numeric text-label-numeric tnum transition-colors ${
                    ratio === String(r) ? 'bg-primary-container text-surface-bright border-primary-container' : 'bg-surface-container-lowest border-border-warm text-primary-container hover:bg-surface-container'
                  }`}>
                  1:{r}
                </button>
              ))}
              <button type="button" role="radio" aria-checked={ratio === 'custom'} onClick={() => { setRatio('custom'); setMethodKey('custom'); }}
                className={`min-h-[44px] px-4 rounded-lg border font-label-caps text-label-caps uppercase transition-colors ${
                  ratio === 'custom' ? 'bg-primary-container text-surface-bright border-primary-container' : 'bg-surface-container-lowest border-border-warm text-primary-container hover:bg-surface-container'
                }`}>
                Custom
              </button>
            </div>
            {ratio === 'custom' && (
              <div className="mt-2">
                <label htmlFor="cc-ratio" className="sr-only">Custom ratio denominator</label>
                <div className="flex items-center gap-2">
                  <span className="font-label-numeric text-label-numeric tnum text-text-secondary">1:</span>
                  <input id="cc-ratio" type="number" min="0" step="any" inputMode="decimal" value={customRatio} placeholder="16"
                    onChange={(e) => setCustomRatio(e.target.value)} onBlur={() => setTouched(true)}
                    className={inputCls(errors.ratio)} aria-invalid={!!errors.ratio} aria-describedby={errors.ratio ? 'cc-ratio-err' : undefined} />
                </div>
                {errors.ratio && <p id="cc-ratio-err" role="alert" className="mt-1 font-body-sm text-body-sm text-error">{errors.ratio}</p>}
              </div>
            )}
          </fieldset>

          <div className="flex gap-2 pt-1">
            <button type="button" onClick={onCalculate} className="btn-primary flex-1">Calculate</button>
            <button type="button" onClick={reset} className="btn-secondary">Reset</button>
          </div>
          <p className="font-body-sm text-body-sm text-text-muted">
            Water is measured in grams by default — brew ratios are defined by mass. Milliliters and fl oz use the stated approximation 1 g of water ≈ 1 ml; mass and volume are otherwise never silently interconverted.
          </p>
          {compact && (
            <a href="/tools/coffee-calculator/" className="inline-flex items-center gap-1 font-label-caps text-label-caps uppercase text-secondary hover:text-primary-container transition-colors">
              Open full calculator <span className="material-symbols-outlined text-[14px]">arrow_forward</span>
            </a>
          )}
        </div>

        {/* Result */}
        <div className="bg-oat-milk p-space-lg flex flex-col" aria-live="polite">
          <p className="font-label-mono-sm text-label-mono-sm uppercase tracking-wider text-text-muted mb-space-md">Result</p>
          {result && valid ? (
            <>
              <div className="flex items-baseline gap-2">
                <span className="font-label-numeric text-[56px] leading-none tnum text-primary-container font-medium">{result.primary.value}</span>
                <span className="font-headline-md text-headline-md text-coffee-brown">{result.primary.unit}</span>
              </div>
              <p className="mt-1 font-label-caps text-label-caps uppercase tracking-wider text-text-secondary">{result.primary.label}</p>
              {'secondary' in result && result.secondary && (
                <div className="mt-space-md flex items-baseline gap-2">
                  <span className="font-label-numeric text-[32px] leading-none tnum text-primary-container">{result.secondary.value}</span>
                  <span className="font-headline-sm text-headline-sm text-coffee-brown">{result.secondary.unit}</span>
                  <span className="font-label-caps text-label-caps uppercase tracking-wider text-text-secondary ml-1">{result.secondary.label}</span>
                </div>
              )}
              {filterYield && (
                <div className="mt-space-md rounded-lg bg-surface-container-lowest/80 border border-border-warm px-3 py-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-label-caps text-label-caps uppercase text-text-secondary">Est. brewed yield</span>
                    <span className="font-label-numeric text-label-numeric tnum text-primary-container">≈ {filterYield.yieldG} g</span>
                  </div>
                  <p className="mt-0.5 font-body-sm text-body-sm text-text-muted">
                    Rough estimate: water − 2 g retained per 1 g grounds ({filterYield.retainedG} g retained). Actual yield varies by grind and filter.
                  </p>
                </div>
              )}
              <div className="mt-space-lg space-y-2">
                <div className="flex justify-between border-b border-border-warm pb-2">
                  <span className="font-label-caps text-label-caps uppercase text-text-muted">Inputs</span>
                  <span className="font-body-sm text-body-sm text-on-surface tnum">{result.summary}</span>
                </div>
                <div className="flex justify-between border-b border-border-warm pb-2">
                  <span className="font-label-caps text-label-caps uppercase text-text-muted">Ratio</span>
                  <span className="font-label-numeric text-label-numeric tnum text-on-surface">1:{ratioDenom}</span>
                </div>
              </div>
              <p className="mt-space-md font-label-mono-sm text-label-mono-sm text-text-muted leading-relaxed">{result.formula}</p>
              <div className="mt-auto pt-space-lg">
                <button type="button" onClick={copyResult} className="btn-secondary w-full">
                  <span className="material-symbols-outlined text-[16px]">{copied ? 'check' : 'content_copy'}</span>
                  <span>{copied ? 'Copied' : 'Copy result'}</span>
                </button>
              </div>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-space-xl">
              <span className="material-symbols-outlined text-[40px] text-crema mb-space-sm">calculate</span>
              <p className="font-body-md text-body-md text-text-secondary max-w-xs">
                Enter valid values to see the calculated result, the formula, and a copyable summary.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
