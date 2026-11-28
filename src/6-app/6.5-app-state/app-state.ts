// 6.5 app-state — loads everything from the Store once, then logs meals and saves the changed day
import type { Day, Meal, Targets } from '../../0-core/0.1-data-model/index';
import type { Store } from '../../0-core/0.2-storage-sync/index';
import { makeTable, type FoodTable } from '../../1-nutrition/1.2-food-table/index';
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
  const { foods, composites } = store.loadFoods();
  const table = makeTable(foods, composites);
  const targets = store.loadTargets() ?? DEFAULT_TARGETS;
  const review = store.loadList('review', validateReviewItems);
  const health = store.loadList('health', validateHealth);
  const actions = store.loadList('actions', validateActions);

  const snapshot = (): Snapshot => ({
    days, table, targets, review, health, actions, today: localDate(now()), problems: store.problems(),
  });
  const logMeal = (meal: Meal) => {
    const r = addMeal(days, localDate(now()), meal);
    store.saveDay(r.day);
    days = r.days;
  };
  return { snapshot, logMeal };
}
