// 6.5 app-state — loads everything from the Store once, then logs meals and saves the changed day
import type { Day, Food, Targets } from '../../0-core/0.1-data-model/index';
import type { Store } from '../../0-core/0.2-storage-sync/index';
import type { FoodTable } from '../../1-nutrition/1.2-food-table/index';
import type { Intake } from '../../5-coach/5.2-intake/index';
import { validateReviewItems, type ReviewItem } from '../../3-progress/3.4-review-items/index';
import { validateHealth, type HealthEntry } from '../../3-progress/3.5-health/index';
import { validateActions, type ActionItem } from '../../3-progress/3.6-action-items/index';
import { deleteFood as dropFood, saveFood as putFood, startFoods } from './foods';
import { saveTargets as putTargets, startTargets } from './targets';
import { dayActions } from './days';
import { localDate } from './state';

export interface Snapshot {
  days: Day[]; table: FoodTable; targets: Targets; today: string;
  review: ReviewItem[]; health: HealthEntry[]; actions: ActionItem[]; problems: string[];
  targetsSaved: boolean; profile: Intake | null;   // no saved targets = first run: show onboarding
}

export function createApp(store: Store, now: () => Date = () => new Date()) {
  let days = store.loadDays();
  const { logMeal, deleteMeal, logWeight } = dayActions(store, now, (d) => { days = d; });
  const foods = startFoods(store);
  const live = { table: foods.table, ...startTargets(store) };   // the parts the app can change
  const review = store.loadList('review', validateReviewItems);
  const health = store.loadList('health', validateHealth);
  const actions = store.loadList('actions', validateActions);

  const snapshot = (): Snapshot => ({
    days, ...live, review, health, actions, today: localDate(now()), problems: [...foods.problems, ...store.problems()],
  });
  const saveFood = (food: Food, oldKey?: string) => {
    const r = putFood(store, food, oldKey);
    if (r.table) live.table = r.table;
    return { error: r.error, dropped: r.dropped };
  };
  const deleteFood = (key: string) => {
    const r = dropFood(store, key);
    live.table = r.table ?? live.table;
    return { error: r.error, dropped: r.dropped };
  };
  /** Save targets (and the intake they came from); a bad value or a profile 5.2 refuses saves nothing. */
  const saveTargets = (t: Targets, intake?: Intake) => {
    const r = putTargets(store, t, intake);
    if (!r.error) Object.assign(live, { targets: t, targetsSaved: true, ...(r.profile ? { profile: r.profile } : {}) });
    return { error: r.error };
  };
  const reload = () => { days = store.loadDays(); };   // call on focus / visibilitychange
  return { snapshot, logMeal, deleteMeal, logWeight, saveFood, deleteFood, saveTargets, reload };
}
