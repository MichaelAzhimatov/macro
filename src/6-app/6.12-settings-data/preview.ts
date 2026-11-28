// 6.12 settings-data — what an import would do, as numbers, before anything is saved
import type { Composite, Day, Food } from '../../0-core/0.1-data-model/index';
import type { Library } from '../../2-training/2.1-exercise-library/index';
import { unresolvedOrSuggested } from '../../2-training/2.2-routines/index';
import { cleanWeights, mergeDays } from '../6.5-app-state/index';

/** In the file: days, meals, workouts, weigh-ins. Against what is stored: what is really new and what would be kept. */
export function previewLog(existing: Day[], parsed: { days: Day[]; errors: string[] }) {
  const clean = cleanWeights(parsed.days);   // what would really be imported
  const m = mergeDays(existing, clean.days);
  return {
    days: clean.days.length,
    meals: clean.days.reduce((n, d) => n + d.meals.length, 0),
    workouts: clean.days.filter((d) => d.training.length > 0 || d.session).length,
    weighIns: clean.days.filter((d) => d.weight.lb !== null).length,
    warnings: [...parsed.errors, ...clean.warnings],
    added: m.added, merged: m.merged, newMeals: m.newMeals, newWorkouts: m.newWorkouts, conflicts: m.conflicts,
  };
}

export const previewFoods = (p: { foods: Food[]; composites: Composite[]; errors: string[] }) =>
  ({ foods: p.foods.length, composites: p.composites.length, warnings: p.errors });

/** Logged exercise names the library cannot place exactly, with its best guess (if any) for the user to confirm. */
export const nameRows = (days: Day[], lib: Library) =>
  unresolvedOrSuggested(days, lib).map((r) => ({ name: r.name, ...(r.suggestion ? { suggestion: r.suggestion } : {}) }));

export const exportFileName = (date: string) => `macro-export-${date}.json`;
