// 6.5 app-state — pure helpers: the local date, adding a meal to a day list, default targets
import { emptyDay, type Day, type Meal, type Targets } from '../../0-core/0.1-data-model/index';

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
  const day = { ...old, meals: [...old.meals, meal] };
  const rest = days.filter((d) => d.date !== date);
  return { days: [...rest, day].sort((a, b) => a.date.localeCompare(b.date)), day };
}
