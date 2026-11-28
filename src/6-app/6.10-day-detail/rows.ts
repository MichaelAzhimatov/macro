// 6.10 day-detail — meal line and the six numbers against targets, shared by every screen that shows a day
import { emptyDay, type Meal, type Targets } from '../../0-core/0.1-data-model/index';
import { dayTotals, remaining } from '../../1-nutrition/1.3-day-totals/index';

/** Small line under a meal's name: time, calories, macros. */
export const mealMeta = (m: Meal): string => `${m.at ?? '–'} · ${m.cal} cal · ${m.protein}p ${m.carb}c ${m.fat}f`;

/** Only these can warn when passed: protein is a target to reach and fiber a minimum. */
const CAPPED = new Set(['cal', 'carb', 'fat', 'sugar']);
const GOAL = { cal: 'cal', protein: 'protein', carb: 'carb', fat: 'fat', sugar: 'sugarMax', fiber: 'fiberMin' } as const;

/** One row per tracked number: eaten, its target, what is left, and whether it is past the target. */
export function todayRows(meals: Meal[], targets: Targets) {
  const eaten = dayTotals({ ...emptyDay(''), meals });
  const left = remaining(eaten, targets);
  return (Object.keys(GOAL) as (keyof typeof GOAL)[]).map((name) => ({
    name, eaten: eaten[name], target: targets[GOAL[name]], left: left[name], over: CAPPED.has(name) && left[name] < 0,
  }));
}
