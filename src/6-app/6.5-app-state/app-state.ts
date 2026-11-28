// 6.5 app-state — loads everything from the Store once, then logs meals and saves the changed day
import type { Day, Food, Meal, Targets } from '../../0-core/0.1-data-model/index';
import type { Store } from '../../0-core/0.2-storage-sync/index';
import { makeTable, validateFoods, type FoodTable } from '../../1-nutrition/1.2-food-table/index';
import { validateReviewItems, type ReviewItem } from '../../3-progress/3.4-review-items/index';
import { validateHealth, type HealthEntry } from '../../3-progress/3.5-health/index';
import { validateActions, type ActionItem } from '../../3-progress/3.6-action-items/index';
import { addMeal, DEFAULT_TARGETS, localDate } from './state';

export interface Snapshot {
  days: Day[]; table: FoodTable; targets: Targets; today: string;
  review: ReviewItem[]; health: HealthEntry[]; actions: ActionItem[]; problems: string[];
}

export function createApp(store: Store, now: () => Date = () => new Date()) {
  let days = store.loadDays();
  const own: string[] = [];   // problems found here, not by the store
  const { foods, composites } = store.loadFoods();
  let table: FoodTable;
  try {
    table = makeTable(foods, composites);
  } catch (e) {   // TODO: switch to 1.2 validateFoods (keeps the good foods) once it lands
    own.push(`Food table couldn't be read: ${(e as Error).message}`);
    table = makeTable([], []);
  }
  const targets = store.loadTargets() ?? DEFAULT_TARGETS;
  const review = store.loadList('review', validateReviewItems);
  const health = store.loadList('health', validateHealth);
  const actions = store.loadList('actions', validateActions);

  const snapshot = (): Snapshot => ({
    days, table, targets, review, health, actions, today: localDate(now()), problems: [...own, ...store.problems()],
  });
  const logMeal = (meal: Meal) => {
    const r = addMeal(store.loadDays(), localDate(now()), meal);   // re-read: another tab may have saved
    store.saveDay(r.day);
    days = r.days;
  };
  const keyOf = (f: Food) => f.key.trim().toLowerCase();
  const load = (without?: string) => {   // re-read: another tab may have saved; keep only what 1.2 accepts
    const { foods, composites } = store.loadFoods();
    const v = validateFoods(foods.filter((f) => keyOf(f) !== without?.trim().toLowerCase()), composites);
    const skipped = store.problems().filter((p) => p.startsWith('macro.v1.foods:'));   // dropped by the store's own reader
    return { ...v, errors: [...skipped, ...v.errors] };
  };
  const commit = (v: ReturnType<typeof validateFoods>) => {
    store.saveFoods({ foods: v.foods, composites: v.composites });
    table = makeTable(v.foods, v.composites);
  };
  /** `dropped`: saved entries that could not be read and were set aside (the store keeps a copy of the old blob). */
  type Saved = { error: string | null; dropped: string[] };
  /** Add or replace a food (`oldKey` when renaming or editing). Returns the 1.2 error, saving nothing, if invalid. */
  const saveFood = (food: Food, oldKey?: string): Saved => {
    const others = load(oldKey);
    const next = validateFoods([...others.foods, food], others.composites);
    if (next.errors.length) return { error: next.errors[0]!, dropped: [] };
    commit(next);
    return { error: null, dropped: others.errors };
  };
  const deleteFood = (key: string): Saved => {
    const v = load(key);
    commit(v);
    return { error: null, dropped: v.errors };
  };
  const reload = () => { days = store.loadDays(); };   // call on focus / visibilitychange
  return { snapshot, logMeal, saveFood, deleteFood, reload };
}
