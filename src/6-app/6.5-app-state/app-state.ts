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
import { workoutActions } from './workout';
import type { Library } from '../../2-training/2.1-exercise-library/index';
import type { Routine } from '../../2-training/2.2-routines/index';
import type { Session } from '../../2-training/2.3-live-session/index';
import { localDate } from './state';

export interface Snapshot {
  days: Day[]; table: FoodTable; targets: Targets; today: string;
  review: ReviewItem[]; health: HealthEntry[]; actions: ActionItem[]; problems: string[];
  targetsSaved: boolean; profile: Intake | null;   // no saved targets = first run: show onboarding
  lib: Library; routines: Routine[]; session: Session | null;   // the workout side
}

export function createApp(store: Store, now: () => Date = () => new Date()) {
  let days = store.loadDays();
  const { logMeal, deleteMeal, logWeight } = dayActions(store, now, (d) => { days = d; });
  const w = workoutActions(store, now, (d) => { days = d; });
  const foods = startFoods(store);
  const lists = () => ({ review: store.loadList('review', validateReviewItems), health: store.loadList('health', validateHealth), actions: store.loadList('actions', validateActions) });
  const live = { table: foods.table, ...startTargets(store), ...lists() };   // the parts the app can change

  const snapshot = (): Snapshot => ({
    days, ...live, lib: w.lib, routines: w.routines(), session: w.session(), today: localDate(now()), problems: [...foods.problems, ...store.problems()],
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
  /** Re-read everything from the store: on focus / visibilitychange, and after a sync changed what is stored. */
  const reload = () => { days = store.loadDays(); Object.assign(live, { table: startFoods(store).table, ...startTargets(store), ...lists() }); };
  /** Run a sync (0.5's `client.sync()`), then show what it merged in. Returns the sync's own result, e.g. for "Not synced — offline". */
  let running: Promise<unknown> | null = null;   // a second tap while a sync runs gets the same sync, not another
  const syncNow = <R>(run: () => Promise<R>): Promise<R> => {
    running ??= (async () => { try { return await run(); } finally { reload(); running = null; } })();
    return running as Promise<R>;
  };
  return { snapshot, logMeal, deleteMeal, logWeight, saveFood, deleteFood, saveTargets, reload, syncNow, workout: w };
}
