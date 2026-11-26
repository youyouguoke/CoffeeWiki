import { useMemo, useState } from 'react';
import { trackEvent } from '../../lib/analytics';

type Mode = 'coffee' | 'water' | 'cups';
type VolUnit = 'g' | 'ml' | 'L' | 'floz';
type MassUnit = 'g' | 'oz';

// Water mass in grams is the primary brewing unit; ml uses the stated 1 g ≈ 1 ml approximation.
const ML_PER: Record<VolUnit, number> = { g: 1, ml: 1, L: 1000, floz: 29.5735 };
const G_PER: Record<MassUnit, number> = { g: 1, oz: 28.3495 };
const VOL_LABEL: Record<VolUnit, string> = { g: 'g', ml: 'ml', L: 'L', floz: 'US fl oz' };
const MASS_LABEL: Record<MassUnit, string> = { g: 'g', oz: 'oz' };

const RATIO_PRESETS = [15, 16, 17];

function round(v: number, dp = 1) {
  const f = 10 ** dp;
  return Math.round(v * f) / f;
}

export default function CoffeeCalculator() {
  const [mode, setMode] = useState<Mode>('coffee');
  const [water, setWater] = useState('320');
  const [waterUnit, setWaterUnit] = useState<VolUnit>('g');
  const [coffee, setCoffee] = useState('20');
  const [coffeeUnit, setCoffeeUnit] = useState<MassUnit>('g');
  const [cups, setCups] = useState('2');
  const [serving, setServing] = useState('240');
  const [servingUnit, setServingUnit] = useState<VolUnit>('g');
  const [ratio, setRatio] = useState('16');
  const [customRatio, setCustomRatio] = useState('');
  const [copied, setCopied] = useState(false);
  const [touched, setTouched] = useState(false);

  const ratioDenom = useMemo(() => {
    const r = ratio === 'custom' ? parseFloat(customRatio) : parseFloat(ratio);
    return Number.isFinite(r) && r > 0 ? r : null;
  }, [ratio, customRatio]);

  const num = (s: string) => {
    const v = parseFloat(s);
    return Number.isFinite(v) ? v : null;
  };

  const errors: Record<string, string> = {};
  if (touched) {
    if (mode === 'coffee' && (!num(water) || num(water)! <= 0)) errors.water = 'Enter a water amount greater than zero.';
    if (mode === 'water' && (!num(coffee) || num(coffee)! <= 0)) errors.coffee = 'Enter a coffee amount greater than zero.';
    if (mode === 'cups') {
      if (!num(cups) || num(cups)! <= 0) errors.cups = 'Enter the number of cups (greater than zero).';
      if (!num(serving) || num(serving)! <= 0) errors.serving = 'Enter a serving size greater than zero.';
    }
    if (ratio === 'custom' && (!num(customRatio) || num(customRatio)! <= 0)) errors.ratio = 'Enter a custom ratio denominator greater than zero (e.g. 16 for 1:16).';
  }

  const result = useMemo(() => {
    if (!ratioDenom) return null;
    if (mode === 'coffee') {
      const w = num(water);
      if (!w || w <= 0) return null;
      const ml = w * ML_PER[waterUnit];
      const doseG = ml / ratioDenom;
      return {
        primary: { value: round(doseG, 1), unit: 'g', label: 'Coffee dose' },
        summary: `${round(w, 1)} ${VOL_LABEL[waterUnit]} water at 1:${ratioDenom}`,
        formula: waterUnit === 'g'
          ? `Coffee dose = ${round(w, 1)} g ÷ ${ratioDenom} = ${round(doseG, 1)} g`
          : `Coffee dose = ${round(w, 2)} ${VOL_LABEL[waterUnit]} ≈ ${round(ml, 0)} g water ÷ ${ratioDenom} = ${round(doseG, 1)} g`,
      };
    }
    if (mode === 'water') {
      const c = num(coffee);
      if (!c || c <= 0) return null;
      const g = c * G_PER[coffeeUnit];
      const ml = g * ratioDenom;
      return {
        primary: { value: round(ml / ML_PER[waterUnit], waterUnit === 'L' ? 2 : waterUnit === 'floz' ? 1 : 0), unit: VOL_LABEL[waterUnit], label: 'Water amount' },
        summary: `${round(c, 1)} ${MASS_LABEL[coffeeUnit]} coffee at 1:${ratioDenom}`,
        formula: waterUnit === 'g'
          ? `Water = ${round(g, 1)} g × ${ratioDenom} = ${round(ml, 0)} g`
          : `Water = ${round(g, 1)} g × ${ratioDenom} = ${round(ml, 0)} g ≈ ${round(ml / ML_PER[waterUnit], waterUnit === 'L' ? 2 : 1)} ${VOL_LABEL[waterUnit]}`,
      };
    }
    const n = num(cups);
    const s = num(serving);
    if (!n || n <= 0 || !s || s <= 0) return null;
    const totalMl = n * s * ML_PER[servingUnit];
    const doseG = totalMl / ratioDenom;
    return {
      primary: { value: round(doseG, 1), unit: 'g', label: 'Total coffee dose' },
      secondary: { value: round(totalMl / ML_PER[waterUnit], waterUnit === 'L' ? 2 : 0), unit: VOL_LABEL[waterUnit], label: 'Total water' },
      summary: `${n} cup${n === 1 ? '' : 's'} × ${s} ${VOL_LABEL[servingUnit]} at 1:${ratioDenom}`,
      formula: `Water = ${n} × ${round(s * ML_PER[servingUnit], 0)} g = ${round(totalMl, 0)} g · Coffee = ${round(totalMl, 0)} g ÷ ${ratioDenom} = ${round(doseG, 1)} g`,
    };
  }, [mode, water, waterUnit, coffee, coffeeUnit, cups, serving, servingUnit, ratioDenom, waterUnit]);

  const valid = result !== null && Object.keys(errors).length === 0;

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
    setWater('320'); setWaterUnit('g'); setCoffee('20'); setCoffeeUnit('g');
    setCups('2'); setServing('240'); setServingUnit('g');
    setRatio('16'); setCustomRatio(''); setTouched(false); setCopied(false);
  };

  const modes: { key: Mode; label: string }[] = [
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
            className={`flex-1 min-w-[140px] min-h-[44px] px-4 rounded-lg font-label-caps text-label-caps uppercase tracking-wider transition-colors ${
              mode === m.key ? 'bg-primary-container text-surface-bright' : 'text-on-surface-variant hover:bg-surface-container-high'
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2">
        {/* Inputs */}
        <div className="p-space-lg space-y-space-md">
          {mode === 'coffee' && (
            <div>
              <label htmlFor="cc-water" className="block font-label-caps text-label-caps uppercase tracking-wider text-roasted-bean mb-1">Water amount</label>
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
                <label htmlFor="cc-outunit" className="block font-label-caps text-label-caps uppercase tracking-wider text-roasted-bean mb-1">Output unit</label>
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
                {errors.serving && <p id="cc-serving-err" role="alert" className="mt-1 font-body-sm text-body-sm text-error">{errors.serving}</p>}
              </div>
            </>
          )}

          {/* Ratio */}
          <fieldset>
            <legend className="font-label-caps text-label-caps uppercase tracking-wider text-roasted-bean mb-1">Coffee-to-water ratio</legend>
            <div className="flex flex-wrap gap-2" role="radiogroup">
              {RATIO_PRESETS.map((r) => (
                <button key={r} type="button" role="radio" aria-checked={ratio === String(r)}
                  onClick={() => setRatio(String(r))}
                  className={`min-h-[44px] px-4 rounded-lg border font-label-numeric text-label-numeric tnum transition-colors ${
                    ratio === String(r) ? 'bg-primary-container text-surface-bright border-primary-container' : 'bg-surface-container-lowest border-border-warm text-primary-container hover:bg-surface-container'
                  }`}>
                  1:{r}
                </button>
              ))}
              <button type="button" role="radio" aria-checked={ratio === 'custom'} onClick={() => setRatio('custom')}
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
