// 6.5 app-state — foods: start-up table, and saving or deleting one food without losing the rest
import type { Food } from '../../0-core/0.1-data-model/index';
import type { Store } from '../../0-core/0.2-storage-sync/index';
import { makeTable, validateFoods, type FoodTable } from '../../1-nutrition/1.2-food-table/index';

/** `table` is the new table when the save went through. `dropped`: saved entries that could not be read. */
export type FoodResult = { error: string | null; dropped: string[]; table: FoodTable | null };

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');
const normFood = (f: Food): Food => ({
  ...f, key: norm(f.key),
  ...(Array.isArray(f.aliases) ? { aliases: f.aliases.map((a) => (typeof a === 'string' ? norm(a) : a)) } : {}),
});

/** The table at start-up: good foods stay, bad ones are reported. */
export function startFoods(store: Store): { table: FoodTable; problems: string[] } {
  const loaded = store.loadFoods();
  const { foods, composites, errors } = validateFoods(loaded.foods, loaded.composites);
  return { table: makeTable(foods, composites), problems: errors.map((e) => `Food table: ${e}`) };
}

/** Re-read the store (another tab may have saved) and keep what 1.2 accepts, minus the food keyed `without`. */
function stored(store: Store, without?: string) {
  const { foods, composites } = store.loadFoods();
  const skip = without === undefined ? null : norm(without);
  const v = validateFoods(foods.filter((f) => norm(f.key) !== skip), composites);
  const skipped = store.problems().filter((p) => p.startsWith('macro.v1.foods:'));   // dropped by the store's own reader
  return { ...v, errors: [...skipped, ...v.errors] };
}

/** Write the foods. If anything stored was dropped, a copy of the old blob is kept aside first. */
function commit(store: Store, v: ReturnType<typeof validateFoods>, dropped: string[]): FoodResult {
  if (dropped.length) store.preserve('foods');
  store.saveFoods({ foods: v.foods, composites: v.composites });
  return { error: null, dropped, table: makeTable(v.foods, v.composites) };
}

/** Add or replace a food (`oldKey` when renaming or editing). Returns the 1.2 error, saving nothing, if invalid. */
export function saveFood(store: Store, food: Food, oldKey?: string): FoodResult {
  const others = stored(store, oldKey);
  const next = validateFoods([...others.foods, normFood(food)], others.composites);
  if (next.errors.length) return { error: next.errors[0]!, dropped: [], table: null };
  if (oldKey !== undefined && norm(oldKey) !== norm(food.key)) forget(store, oldKey);   // a rename deletes the old key
  return commit(store, next, others.errors);
}

/** Delete by recording a tombstone (saving a list without a food never deletes it), so sync cannot bring it back. */
function forget(store: Store, key: string) {
  const f = store.loadFoods().foods.find((x) => norm(x.key) === norm(key));
  if (f) store.deleteFood(f.key);
}

export function deleteFood(store: Store, key: string): FoodResult {
  forget(store, key);
  const v = stored(store, key);
  return commit(store, v, v.errors);
}
