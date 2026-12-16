// Shared recipe water-mass display and timer-stage derivation.
// Single source of truth used by recipe detail pages, recipe cards, and the Brew Timer
// so the two surfaces never drift (QA P0-02 / P0-03).

import type { Range, Recipe, RecipeStep } from './types';

function fmtRange(v: Range | number | null | undefined, unit = ''): string {
  if (v === null || v === undefined) return 'Not Specified';
  if (typeof v === 'number') return `${v}${unit}`;
  return v.min === v.max ? `${v.min}${unit}` : `${v.min}–${v.max}${unit}`;
}

function fmtSeconds(v: Range | number | null | undefined): string {
  if (v === null || v === undefined) return 'Not Specified';
  const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
  if (typeof v === 'number') return fmt(v);
  return v.min === v.max ? fmt(v.min) : `${fmt(v.min)}–${fmt(v.max)}`;
}

export interface TimerStage {
  name: string;
  /** Stage duration in seconds (default option when configurable). */
  duration_s: number;
  /** Cumulative water mass target in grams to reach by the end of this stage. */
  water_g?: number;
  /** Optional / configurable wait stage bounds and presets. */
  min_duration_s?: number;
  max_duration_s?: number;
  duration_options_s?: number[];
  is_optional?: boolean;
}

export interface TimerPreset {
  key: string;
  label: string;
  stages: TimerStage[];
  /** Earliest and latest expected finish (seconds), e.g. French press 9:00–12:00. */
  completion_range_s?: { min: number; max: number };
  /** Action cues at stage boundaries that carry no invented duration (e.g. skim at 4:00). */
  boundary_notes?: Record<number, string>;
}

export interface RecipeWaterDisplay {
  /** Canonical mass string, e.g. "500 g". */
  massLabel: string;
  /** Original source unit note, e.g. "Source: 300 ml" when the source stated ml. */
  sourceLabel: string | null;
  conversionNote: string | null;
}

export function recipeWaterDisplay(r: Recipe): RecipeWaterDisplay | null {
  if (r.beverage_yield_g) {
    return { massLabel: `${fmtRange(r.beverage_yield_g, ' g')} yield`, sourceLabel: null, conversionNote: null };
  }
  if (r.water_mass_g === undefined) return null;
  const massLabel = fmtRange(r.water_mass_g, ' g');
  const sourceLabel =
    r.original_water_value !== undefined && r.original_water_unit
      ? `Source: ${fmtRange(r.original_water_value, ` ${r.original_water_unit}`)}`
      : null;
  return { massLabel, sourceLabel, conversionNote: r.water_conversion_note ?? null };
}

interface TimedGroup {
  start_s: number;
  names: string[];
  steps: RecipeStep[];
}

/**
 * Convert recipe steps with explicit timing into timer stages.
 * Never infers durations from narrative prose; untimed trailing steps are not given fake durations.
 */
export function buildTimerPreset(r: Recipe): TimerPreset | null {
  const groups: TimedGroup[] = [];
  for (const s of r.steps) {
    if (typeof s.start_time_s !== 'number' || !Number.isFinite(s.start_time_s) || s.start_time_s < 0) continue;
    const last = groups[groups.length - 1];
    if (last && last.start_s === s.start_time_s) {
      last.names.push(s.title);
      last.steps.push(s);
    } else {
      groups.push({ start_s: s.start_time_s, names: [s.title], steps: [s] });
    }
  }
  if (groups.length < 2) return null;

  const stages: TimerStage[] = [];
  let minFinish = 0;
  let maxFinish = 0;
  let hasConfigurable = false;
  const boundaryNotes: Record<number, string> = {};

  for (let i = 0; i < groups.length; i++) {
    const g = groups[i];
    const next = groups[i + 1];
    const explicit = g.steps.find((s) => typeof s.duration_s === 'number' && s.duration_s > 0);
    const waterTargets = g.steps.map((s) => s.water_mass_g).filter((w): w is number => typeof w === 'number' && w >= 0);
    const water = waterTargets.length > 0 ? Math.max(...waterTargets) : undefined;

    if (!next) {
      // Final timed marker (e.g. Hario "Main pour" at 2:30 with 250 g target):
      // attach its cumulative target to the preceding active stage rather than inventing a duration.
      if (water !== undefined && stages.length > 0) {
        stages[stages.length - 1].water_g = water;
      }
      minFinish = Math.max(minFinish, g.start_s);
      maxFinish = Math.max(maxFinish, g.start_s);
      continue;
    }

    const span = next.start_s - g.start_s;
    if (!explicit && span <= 0) continue;

    const options = explicit?.duration_options_s?.filter((d) => Number.isFinite(d) && d > 0);
    const stage: TimerStage = {
      name: g.names.join(' & '),
      duration_s: explicit ? explicit.duration_s! : span,
      ...(water !== undefined ? { water_g: water } : {}),
      ...(explicit?.is_optional ? { is_optional: true } : {}),
      ...(explicit?.min_duration_s ? { min_duration_s: explicit.min_duration_s } : {}),
      ...(explicit?.max_duration_s ? { max_duration_s: explicit.max_duration_s } : {}),
      ...(options && options.length > 0 ? { duration_options_s: options } : {}),
    };
    stages.push(stage);
    const lo = stage.min_duration_s ?? stage.duration_s;
    const hi = stage.max_duration_s ?? stage.duration_s;
    if (stage.duration_options_s) hasConfigurable = true;
    minFinish += lo;
    maxFinish += hi;
  }

  if (stages.length === 0) return null;
  // Ensure the cumulative water target never decreases across stages.
  for (let i = 1; i < stages.length; i++) {
    if (stages[i].water_g !== undefined && stages[i - 1].water_g !== undefined && stages[i].water_g! < stages[i - 1].water_g!) {
      delete stages[i].water_g;
    }
  }

  return {
    key: r.slug,
    label: r.title.length > 24 ? r.title.slice(0, 24) + '…' : r.title,
    stages,
    ...(hasConfigurable ? { completion_range_s: { min: minFinish, max: maxFinish } } : {}),
    ...(Object.keys(boundaryNotes).length > 0 ? { boundary_notes: boundaryNotes } : {}),
  };
}

export function formatCompletionRange(range: { min: number; max: number }): string {
  return `${fmtSeconds(range.min)}–${fmtSeconds(range.max)}`;
}

/** Validate editable timer stages: positive finite durations and non-decreasing cumulative water. */
export function validateTimerStages(stages: TimerStage[]): string[] {
  const errors: string[] = [];
  let prevWater = 0;
  stages.forEach((s, i) => {
    if (!Number.isFinite(s.duration_s) || s.duration_s <= 0) {
      errors.push(`Stage ${i + 1} duration must be greater than zero.`);
    }
    if (s.water_g !== undefined) {
      if (!Number.isFinite(s.water_g) || s.water_g < 0) {
        errors.push(`Stage ${i + 1} cumulative water cannot be negative.`);
      } else if (s.water_g < prevWater) {
        errors.push(`Stage ${i + 1} cumulative water (${s.water_g} g) is less than the previous stage (${prevWater} g).`);
      } else {
        prevWater = s.water_g;
      }
    }
  });
  return errors;
}

export function recipeTotalTimeLabel(r: Recipe): string {
  if (r.steps.some((s) => s.duration_options_s)) {
    const p = buildTimerPreset(r);
    if (p?.completion_range_s) return formatCompletionRange(p.completion_range_s);
  }
  if (r.total_brew_time_s === null) return 'Not Specified';
  return fmtSeconds(r.total_brew_time_s);
}

export function isRange(v: number | Range): v is Range {
  return typeof v === 'object' && v !== null;
}
