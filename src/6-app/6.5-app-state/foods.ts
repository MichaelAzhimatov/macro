// 6.5 app-state — foods: start-up table, and saving or deleting one food without losing the rest
import type { Composite, Food } from '../../0-core/0.1-data-model/index';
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

type Table = { foods: Food[]; composites: Composite[] };
const problems = (t: Table) => validateFoods(t.foods, t.composites).errors;

/** Try `next` in place of `now`: it is taken only if it adds no problem the stored table did not already have. */
function accept(now: Table, next: Table): string | null {
  const before = problems(now);
  return problems(next).find((e) => !before.includes(e)) ?? null;
}

/** Merge imported foods and composites. Each file entry is checked first and replaces a stored one only if it passes;
 *  a bad entry leaves the stored one alone and is listed. */
export function importFoods(store: Store, foods: Food[], composites: Composite[]): { saved: number; dropped: string[]; table: FoodTable } {
  const others = stored(store);
  let now: Table = { foods: others.foods, composites: others.composites };
  const dropped: string[] = [];
  let saved = 0;
  const take = (name: string, hadOld: boolean, next: Table) => {
    const why = accept(now, next);
    if (why) dropped.push(`${hadOld ? 'kept yours' : 'not saved'}: ${name} (file entry invalid: ${why})`);
    else { now = next; saved++; }
  };
  for (const raw of foods) {
    const f = normFood(raw), rest = now.foods.filter((x) => norm(x.key) !== f.key);
    take(f.key || '(no name)', rest.length < now.foods.length, { ...now, foods: [...rest, f] });
  }
  for (const c of composites) {
    const key = norm(c.key), rest = now.composites.filter((x) => norm(x.key) !== key);
    take(key || '(no name)', rest.length < now.composites.length, { ...now, composites: [...rest, c] });
  }
  commit(store, { ...now, errors: [] }, others.errors);
  return { saved, dropped, table: makeTable(now.foods, now.composites) };
}
