// 6.5 app-state — loads everything from the Store once, then logs meals and saves the changed day
import type { Day, Food, Meal, Targets } from '../../0-core/0.1-data-model/index';
import type { Store } from '../../0-core/0.2-storage-sync/index';
import { makeTable, validateFoods, type FoodTable } from '../../1-nutrition/1.2-food-table/index';
import { validateIntake, type Intake } from '../../5-coach/5.2-intake/index';
import { validateReviewItems, type ReviewItem } from '../../3-progress/3.4-review-items/index';
import { validateHealth, type HealthEntry } from '../../3-progress/3.5-health/index';
import { validateActions, type ActionItem } from '../../3-progress/3.6-action-items/index';
import { addMeal, DEFAULT_TARGETS, localDate, localTime, removeMeal, setWeight, validWeight } from './state';

export interface Snapshot {
  days: Day[]; table: FoodTable; targets: Targets; today: string;
  review: ReviewItem[]; health: HealthEntry[]; actions: ActionItem[]; problems: string[];
  targetsSaved: boolean; profile: Intake | null;   // no saved targets = first run: show onboarding
}

/** The stored profile list: each entry must pass 5.2's intake checks. */
const validateProfile = (raw: unknown) => {
  const rows = Array.isArray(raw) ? raw : [];
  const checked = rows.map((r) => validateIntake(r));
  return { items: checked.flatMap((c) => (c.intake ? [c.intake] : [])), errors: checked.flatMap((c) => c.errors) };
};

export function createApp(store: Store, now: () => Date = () => new Date()) {
  let days = store.loadDays();
  const own: string[] = [];   // problems found here, not by the store
  const loaded = store.loadFoods();
  const { foods, composites, errors } = validateFoods(loaded.foods, loaded.composites);   // good foods stay; bad ones are reported
  own.push(...errors.map((e) => `Food table: ${e}`));
  let table = makeTable(foods, composites);
  const saved = store.loadTargets();
  let targets = saved ?? DEFAULT_TARGETS;
  let targetsSaved = saved !== null;
  let profile: Intake | null = store.loadList('profile', validateProfile)[0] ?? null;
  const review = store.loadList('review', validateReviewItems);
  const health = store.loadList('health', validateHealth);
  const actions = store.loadList('actions', validateActions);

  const snapshot = (): Snapshot => ({
    days, table, targets, targetsSaved, profile, review, health, actions, today: localDate(now()), problems: [...own, ...store.problems()],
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
  const commitFoods = (v: ReturnType<typeof validateFoods>) => {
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
    commitFoods(next);
    return { error: null, dropped: others.errors };
  };
  const deleteFood = (key: string): Saved => {
    const v = load(key);
    commitFoods(v);
    return { error: null, dropped: v.errors };
  };
  /** Save targets (and the intake they came from). An invalid profile throws and nothing is written. */
  const saveTargets = (t: Targets, intake?: Intake) => {
    if (intake) {
      const v = validateIntake(intake);
      if (!v.intake) throw new Error(v.errors.join('; '));
      store.saveList('profile', [v.intake], validateProfile);
      profile = v.intake;
    }
    store.saveTargets(t);
    targets = t;
    targetsSaved = true;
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
  return { snapshot, logMeal, deleteMeal, logWeight, saveFood, deleteFood, saveTargets, reload };
}
