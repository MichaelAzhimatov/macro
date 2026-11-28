// 6.5 app-state — pure helpers: the local date, adding a meal to a day list, default targets
import { emptyDay, newId, type Day, type Meal, type Targets } from '../../0-core/0.1-data-model/index';

/** Generic starting targets until onboarding (5.2) exists. */
export const DEFAULT_TARGETS: Targets = { cal: 2500, protein: 150, carb: 300, fat: 80, sugarMax: 60, fiberMin: 30 };

/** Local YYYY-MM-DD (never the UTC date, which would roll over at the wrong hour). */
export function localDate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Append a meal to the day with `date` (created if missing). Returns the new list and the changed day. */
export function addMeal(days: Day[], date: string, meal: Meal): { days: Day[]; day: Day } {
  const old = days.find((d) => d.date === date) ?? emptyDay(date);
  const day = { ...old, meals: [...old.meals, { ...meal, id: meal.id ?? newId(), rev: meal.rev ?? 0 }] };
  const rest = days.filter((d) => d.date !== date);
  return { days: [...rest, day].sort((a, b) => a.date.localeCompare(b.date)), day };
}

const put = (days: Day[], day: Day): Day[] => [...days.filter((d) => d.date !== day.date), day].sort((a, b) => a.date.localeCompare(b.date));

/** Local HH:MM. */
export function localTime(d: Date): string {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** A weight in lb (number, or typed plain decimal) rounded to 1 decimal, if it is then within 50-700; else null. */
export function validWeight(v: unknown): number | null {
  const plain = typeof v === 'string' && /^\d+(\.\d+)?$/.test(v.trim());   // no hex, exponent or sign
  const n = typeof v === 'number' ? v : plain ? Number(v) : NaN;
  const r = Math.round(n * 10) / 10;
  return Number.isFinite(r) && r >= 50 && r <= 700 ? r : null;
}

/** Set the day's weigh-in (day created if missing). */
export function setWeight(days: Day[], date: string, lb: number, at: string): { days: Day[]; day: Day } {
  const day = { ...(days.find((d) => d.date === date) ?? emptyDay(date)), weight: { lb, at } };
  return { days: put(days, day), day };
}

/** Remove the meal at `index` only if it is still `expected` (same name and time); null when it is not. */
export function removeMeal(days: Day[], date: string, index: number, expected: Meal): { days: Day[]; day: Day } | null {
  const old = days.find((d) => d.date === date);
  const m = old?.meals[index];
  if (!old || !m || m.name !== expected.name || m.at !== expected.at) return null;
  const day = { ...old, meals: old.meals.filter((_, i) => i !== index), deleted: [...old.deleted, ...(m.id ? [m.id] : [])] };   // a tombstone, so sync cannot bring it back
  return { days: put(days, day), day };
}

/** Imported weigh-ins pass the same check as a typed one (50-700 lb); a day with one outside is kept without its weight and a warning says so. */
export function cleanWeights(days: Day[]): { days: Day[]; warnings: string[] } {
  const warnings: string[] = [];
  const out = days.map((d) => {
    if (d.weight.lb === null) return d;
    const v = validWeight(d.weight.lb);
    if (v !== null) return v === d.weight.lb ? d : { ...d, weight: { ...d.weight, lb: v } };
    warnings.push(`${d.date}: weight ${d.weight.lb} not imported (outside 50–700 lb)`);
    return { ...d, weight: { lb: null, at: null } };
  });
  return { days: out, warnings };
}

