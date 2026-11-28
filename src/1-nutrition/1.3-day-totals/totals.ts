// 1.3 day-totals — sums a day's meals, what is left, and how much was itemised
import { ZERO, type Day, type Macros, type Targets } from '../../0-core/0.1-data-model/index';

/** Finite numbers and numeric strings only; anything else, and negatives, count as 0. */
const num = (v: unknown): number => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
  return Number.isFinite(n) && n > 0 ? n : 0;
};
const meals = (day: Day): Record<string, unknown>[] => {
  const all: unknown[] = Array.isArray(day?.meals) ? Array.from(day.meals) : [];
  return all.filter((m): m is Record<string, unknown> => !!m && typeof m === 'object');
};
const fiber1 = (n: number) => Math.round(n * 10) / 10;
const KEYS = Object.keys(ZERO) as (keyof Macros)[];

/** Sum of all meals; tolerant of null/hole meals and non-numeric fields. */
export function dayTotals(day: Day): Macros {
  const t: Macros = { ...ZERO };
  for (const m of meals(day)) for (const k of KEYS) t[k] += num(m[k]);
  for (const k of KEYS) t[k] = k === 'fiber' ? fiber1(t[k]) : Math.round(t[k]);
  return t;
}

/** Target minus eaten for each nutrient (sugarMax and fiberMin act as the targets). */
export function remaining(totals: Macros, targets: Targets): Macros {
  const goal: Macros = { cal: targets.cal, protein: targets.protein, carb: targets.carb, fat: targets.fat, sugar: targets.sugarMax, fiber: targets.fiberMin };
  const r = { ...ZERO };
  for (const k of KEYS) r[k] = k === 'fiber' ? fiber1(goal[k] - totals[k]) : Math.round(goal[k] - totals[k]);
  return r;
}

/** Calorie-weighted average of meal q (0–100); 0 when there are no calories. */
export function itemisedShare(day: Day): number {
  let cal = 0, weighted = 0;
  for (const m of meals(day)) {
    const c = num(m.cal);
    cal += c;
    weighted += c * Math.min(100, num(m.q));
  }
  return cal > 0 ? Math.round(weighted / cal) : 0;
}
