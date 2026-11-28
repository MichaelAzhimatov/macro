// 6.5 app-state — loads everything from the Store once, then logs meals and saves the changed day
import type { Day, Meal, Targets } from '../../0-core/0.1-data-model/index';
import type { Store } from '../../0-core/0.2-storage-sync/index';
import { makeTable, validateFoods, type FoodTable } from '../../1-nutrition/1.2-food-table/index';
import { validateReviewItems, type ReviewItem } from '../../3-progress/3.4-review-items/index';
import { validateHealth, type HealthEntry } from '../../3-progress/3.5-health/index';
import { validateActions, type ActionItem } from '../../3-progress/3.6-action-items/index';
import { addMeal, DEFAULT_TARGETS, localDate, localTime, removeMeal, setWeight, validWeight } from './state';

export interface Snapshot {
  days: Day[]; table: FoodTable; targets: Targets; today: string;
  review: ReviewItem[]; health: HealthEntry[]; actions: ActionItem[]; problems: string[];
}

export function createApp(store: Store, now: () => Date = () => new Date()) {
  let days = store.loadDays();
  const own: string[] = [];   // problems found here, not by the store
  const loaded = store.loadFoods();
  const { foods, composites, errors } = validateFoods(loaded.foods, loaded.composites);   // good foods stay; bad ones are reported
  own.push(...errors.map((e) => `Food table: ${e}`));
  const table = makeTable(foods, composites);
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
  const commit = (r: { days: Day[]; day: Day }) => { store.saveDay(r.day); days = r.days; };
  /** Delete the meal at `index` of `date` if it is still `expected`; false (nothing saved) otherwise. */
  const deleteMeal = (date: string, index: number, expected: Meal): boolean => {
    const r = removeMeal(store.loadDays(), date, index, expected);
    if (r) commit(r);
    return !!r;
  };
  /** Save today's weigh-in; false (nothing saved) unless finite and within 50-700 lb. */
  const logWeight = (lb: number): boolean => {
    const v = validWeight(lb);
    if (v === null) return false;
    const t = now();
    commit(setWeight(store.loadDays(), localDate(t), v, localTime(t)));
    return true;
  };
  const reload = () => { days = store.loadDays(); };   // call on focus / visibilitychange
  return { snapshot, logMeal, deleteMeal, logWeight, reload };
}
