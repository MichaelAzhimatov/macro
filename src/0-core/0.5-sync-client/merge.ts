// 0.5 sync-client — merging one day edited on two sides; a meal is never lost
import type { Day, Meal } from '../0.1-data-model';

const mealKey = (m: Meal) => `${m.at ?? ''}|${m.name}`;

/** `newer` is the side changed most recently. Meals: union by (at, name), the newer copy wins a duplicate.
 *  Weight: the newer side's, unless it has no reading. Everything else: the newer side's. */
export function mergeDay(newer: Day, older: Day): Day {
  const meals = new Map<string, Meal>();
  for (const m of [...older.meals, ...newer.meals]) meals.set(mealKey(m), m);
  const both = [...meals.values()].sort((a, b) => (a.at ?? '99:99').localeCompare(b.at ?? '99:99'));
  return { ...newer, meals: both, weight: newer.weight.lb !== null ? newer.weight : older.weight };
}
