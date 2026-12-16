import { useMemo, useState } from 'react';
import { trackEvent } from '../../lib/analytics';
import { calculateCost, compareHomeVsCafe, parsePositive, validateCost } from '../../lib/calculations';

const CURRENCIES = ['USD', 'EUR', 'GBP', 'JPY', 'AUD', 'CAD', 'CHF', 'CNY'];

export default function CoffeeCostCalculator() {
  const [currency, setCurrency] = useState('USD');
  const [price, setPrice] = useState('16');
  const [weightG, setWeightG] = useState('250');
  const [doseG, setDoseG] = useState('20');
  const [filterCost, setFilterCost] = useState('');
  const [milkCost, setMilkCost] = useState('');
  const [otherCost, setOtherCost] = useState('');
  const [cupsPerWeek, setCupsPerWeek] = useState('7');
  const [cafePrice, setCafePrice] = useState('4.50');
  const [touched, setTouched] = useState(false);

  const num = (s: string) => {
    const v = parseFloat(s);
    return Number.isFinite(v) ? v : null;
  };

  const errors: Record<string, string> = touched
    ? {
        ...validateCost({ price, weightG, doseG, filterCost, milkCost, otherCost }),
        ...(parsePositive(cupsPerWeek) === null ? { cupsPerWeek: 'Enter cups per week greater than zero.' } : {}),
        ...(parsePositive(cafePrice) === null ? { cafePrice: 'Enter a café price greater than zero.' } : {}),
      }
    : {};

  const result = useMemo(
    () => calculateCost({ price, weightG, doseG, filterCost, milkCost, otherCost }),
    [price, weightG, doseG, filterCost, milkCost, otherCost]
  );

  const valid = result !== null && Object.keys(errors).length === 0;
  const comparison = useMemo(
    () => (valid ? compareHomeVsCafe(result.total, Number(cafePrice), Number(cupsPerWeek)) : null),
    [valid, result, cafePrice, cupsPerWeek]
  );
  const money = (v: number) =>
    new Intl.NumberFormat('en', { style: 'currency', currency }).format(v);

  const calculate = () => {
    setTouched(true);
    trackEvent('calculator_use', {
      tool_name: 'coffee_cost_calculator',
      mode: 'cost',
      input_unit: currency,
      output_unit: currency,
      is_valid: valid,
    });
  };

  const inputCls = (err?: string) => `input-field tnum ${err ? 'border-error ring-2 ring-error/20' : ''}`;

  return (
    <div className="card overflow-hidden">
      <div className="grid grid-cols-1 lg:grid-cols-2">
        <div className="p-space-lg space-y-space-md">
          <div>
            <label htmlFor="cost-currency" className="block font-label-caps text-label-caps uppercase tracking-wider text-roasted-bean mb-1">Currency</label>
            <select id="cost-currency" value={currency} onChange={(e) => setCurrency(e.target.value)} className="input-field">
              {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="cost-price" className="block font-label-caps text-label-caps uppercase tracking-wider text-roasted-bean mb-1">Bean price / package</label>
              <input id="cost-price" type="number" min="0" step="any" inputMode="decimal" value={price}
                onChange={(e) => setPrice(e.target.value)} onBlur={() => setTouched(true)}
                className={inputCls(errors.price)} aria-invalid={!!errors.price} aria-describedby={errors.price ? 'cost-price-err' : undefined} />
              {errors.price && <p id="cost-price-err" role="alert" className="mt-1 font-body-sm text-body-sm text-error">{errors.price}</p>}
            </div>
            <div>
              <label htmlFor="cost-weight" className="block font-label-caps text-label-caps uppercase tracking-wider text-roasted-bean mb-1">Package weight (g)</label>
              <input id="cost-weight" type="number" min="0" step="any" inputMode="decimal" value={weightG}
                onChange={(e) => setWeightG(e.target.value)} onBlur={() => setTouched(true)}
                className={inputCls(errors.weight)} aria-invalid={!!errors.weight} aria-describedby={errors.weight ? 'cost-weight-err' : undefined} />
              {errors.weight && <p id="cost-weight-err" role="alert" className="mt-1 font-body-sm text-body-sm text-error">{errors.weight}</p>}
            </div>
          </div>
          <div>
            <label htmlFor="cost-dose" className="block font-label-caps text-label-caps uppercase tracking-wider text-roasted-bean mb-1">Coffee dose per brew (g)</label>
            <input id="cost-dose" type="number" min="0" step="any" inputMode="decimal" value={doseG}
              onChange={(e) => setDoseG(e.target.value)} onBlur={() => setTouched(true)}
              className={inputCls(errors.dose)} aria-invalid={!!errors.dose} aria-describedby={errors.dose ? 'cost-dose-err' : undefined} />
            {errors.dose && <p id="cost-dose-err" role="alert" className="mt-1 font-body-sm text-body-sm text-error">{errors.dose}</p>}
          </div>
          <fieldset>
            <legend className="font-label-caps text-label-caps uppercase tracking-wider text-roasted-bean mb-1">Optional extras per brew</legend>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label htmlFor="cost-filter" className="block font-body-sm text-body-sm text-text-secondary mb-1">Filter</label>
                <input id="cost-filter" type="number" min="0" step="any" inputMode="decimal" value={filterCost} placeholder="0.00"
                  onChange={(e) => setFilterCost(e.target.value)} className={inputCls(errors.filter)} aria-invalid={!!errors.filter} />
              </div>
              <div>
                <label htmlFor="cost-milk" className="block font-body-sm text-body-sm text-text-secondary mb-1">Milk</label>
                <input id="cost-milk" type="number" min="0" step="any" inputMode="decimal" value={milkCost} placeholder="0.00"
                  onChange={(e) => setMilkCost(e.target.value)} className={inputCls(errors.milk)} aria-invalid={!!errors.milk} />
              </div>
              <div>
                <label htmlFor="cost-other" className="block font-body-sm text-body-sm text-text-secondary mb-1">Other</label>
                <input id="cost-other" type="number" min="0" step="any" inputMode="decimal" value={otherCost} placeholder="0.00"
                  onChange={(e) => setOtherCost(e.target.value)} className={inputCls(errors.other)} aria-invalid={!!errors.other} />
              </div>
            </div>
          </fieldset>
          <fieldset>
            <legend className="font-label-caps text-label-caps uppercase tracking-wider text-roasted-bean mb-1">Home vs café comparison</legend>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="cost-cups-week" className="block font-body-sm text-body-sm text-text-secondary mb-1">Cups per week</label>
                <input id="cost-cups-week" type="number" min="1" step="1" inputMode="numeric" value={cupsPerWeek}
                  onChange={(e) => setCupsPerWeek(e.target.value)} onBlur={() => setTouched(true)}
                  className={inputCls(errors.cupsPerWeek)} aria-invalid={!!errors.cupsPerWeek} aria-describedby={errors.cupsPerWeek ? 'cost-cups-week-err' : undefined} />
                {errors.cupsPerWeek && <p id="cost-cups-week-err" role="alert" className="mt-1 font-body-sm text-body-sm text-error">{errors.cupsPerWeek}</p>}
              </div>
              <div>
                <label htmlFor="cost-cafe-price" className="block font-body-sm text-body-sm text-text-secondary mb-1">Café price per cup</label>
                <input id="cost-cafe-price" type="number" min="0" step="any" inputMode="decimal" value={cafePrice}
                  onChange={(e) => setCafePrice(e.target.value)} onBlur={() => setTouched(true)}
                  className={inputCls(errors.cafePrice)} aria-invalid={!!errors.cafePrice} aria-describedby={errors.cafePrice ? 'cost-cafe-price-err' : undefined} />
                {errors.cafePrice && <p id="cost-cafe-price-err" role="alert" className="mt-1 font-body-sm text-body-sm text-error">{errors.cafePrice}</p>}
              </div>
            </div>
          </fieldset>
          <button type="button" onClick={calculate} className="btn-primary w-full">Calculate</button>
          <p className="font-body-sm text-body-sm text-text-muted">
            Ingredient costs only — equipment purchase costs are intentionally kept separate.
          </p>
        </div>

        <div className="bg-oat-milk p-space-lg flex flex-col" aria-live="polite">
          <p className="font-label-mono-sm text-label-mono-sm uppercase tracking-wider text-text-muted mb-space-md">Result</p>
          {result && valid ? (
            <>
              <div className="flex items-baseline gap-2">
                <span className="font-label-numeric text-[56px] leading-none tnum text-primary-container font-medium">{money(result.total)}</span>
              </div>
              <p className="mt-1 font-label-caps text-label-caps uppercase tracking-wider text-text-secondary">Total cost per cup</p>
              <div className="mt-space-lg space-y-2">
                <div className="flex justify-between border-b border-border-warm pb-2">
                  <span className="font-label-caps text-label-caps uppercase text-text-muted">Coffee beans</span>
                  <span className="font-label-numeric text-label-numeric tnum text-on-surface">{money(result.beanCost)}</span>
                </div>
                <div className="flex justify-between border-b border-border-warm pb-2">
                  <span className="font-label-caps text-label-caps uppercase text-text-muted">Extras</span>
                  <span className="font-label-numeric text-label-numeric tnum text-on-surface">{money(result.extras)}</span>
                </div>
                <div className="flex justify-between border-b border-border-warm pb-2">
                  <span className="font-label-caps text-label-caps uppercase text-text-muted">Bean cost per gram</span>
                  <span className="font-label-numeric text-label-numeric tnum text-on-surface">{money(result.perGram)}</span>
                </div>
                <div className="flex justify-between border-b border-border-warm pb-2">
                  <span className="font-label-caps text-label-caps uppercase text-text-muted">Per 100 cups</span>
                  <span className="font-label-numeric text-label-numeric tnum text-on-surface">{money(result.per100)}</span>
                </div>
              </div>

              {comparison && (
                <div className="mt-space-md rounded-lg border border-border-warm bg-surface-container-lowest/80 p-3">
                  <p className="font-label-caps text-label-caps uppercase text-text-secondary mb-2">At {cupsPerWeek} cup{Number(cupsPerWeek) === 1 ? '' : 's'} / week</p>
                  <div className="space-y-1.5">
                    <div className="flex justify-between">
                      <span className="font-body-sm text-body-sm text-on-surface-variant">Home brewing / year</span>
                      <span className="font-label-numeric text-label-numeric tnum text-on-surface">{money(comparison.yearlyHome)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="font-body-sm text-body-sm text-on-surface-variant">Café at {money(Number(cafePrice))} / year</span>
                      <span className="font-label-numeric text-label-numeric tnum text-on-surface">{money(comparison.yearlyCafe)}</span>
                    </div>
                    <div className="flex justify-between border-t border-border-warm pt-1.5 mt-1">
                      <span className="font-label-caps text-label-caps uppercase text-roasted-bean">Monthly savings</span>
                      <span className="font-label-numeric text-label-numeric tnum text-primary-container">{money(comparison.monthlySavings)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="font-label-caps text-label-caps uppercase text-roasted-bean">Annual savings</span>
                      <span className={`font-label-numeric text-label-numeric tnum ${comparison.yearlySavings >= 0 ? 'text-success' : 'text-caramel'}`}>
                        {money(comparison.yearlySavings)}
                      </span>
                    </div>
                  </div>
                  <p className="mt-2 font-body-sm text-body-sm text-text-muted">52 weeks per year, ingredient costs only. Negative savings means home brewing costs more at these inputs.</p>
                </div>
              )}

              <p className="mt-space-md font-label-mono-sm text-label-mono-sm text-text-muted leading-relaxed">
                Beans = ({money(num(price) ?? 0)} ÷ {weightG} g) × {doseG} g. Extras added at face value per brew.
              </p>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-space-xl">
              <span className="material-symbols-outlined text-[40px] text-crema mb-space-sm">payments</span>
              <p className="font-body-md text-body-md text-text-secondary max-w-xs">
                Enter your bean price, package weight, and dose to estimate the cost per cup.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
