// 0.5 sync-client — test support: the random operations a user, a second phone or the connector can do, and what they must leave behind
import { emptyDay, ZERO } from '../../0.1-data-model';
import type { Day, Food, Meal } from '../../0.1-data-model';
import type { Rng } from './prng';
import type { Device } from './net';
import type { SimServer } from './servers';
import { listOk } from './net';

export const DATES = ['2030-03-01', '2030-03-02', '2030-03-03'];

/** What happened, so the end state can be judged: never forget a kept item, never revive a deleted one. */
export function oracle() {
  return {
    meals: new Map<string, Set<number>>(), deleted: new Set<string>(), weights: new Map<string, Set<number>>(),
    wipedDays: new Set<string>(), foods: new Map<string, Set<number>>(), foodsDeleted: new Set<string>(), lists: new Set<string>(),
  };
}
export type Oracle = ReturnType<typeof oracle>;

const food = (key: string, cal: number, from?: Food): Food => ({ ...from, key, per: 'g', macros: { ...ZERO, cal }, source: 'label' });
const load = (dev: Device, date: string): Day => dev.store.loadDays().find((d) => d.date === date) ?? emptyDay(date);
const liveMeals = (dev: Device) => dev.store.loadDays().flatMap((d) => d.meals.map((m) => ({ date: d.date, m })));
/** Foods can be deleted by key; on code without that API the best a caller can do is leave it out of the saved list. */
const removeFood = (dev: Device, key: string) => {
  const s = dev.store as unknown as { deleteFood?: (k: string) => void };
  if (s.deleteFood) return s.deleteFood(key);
  const f = dev.store.loadFoods();
  dev.store.saveFoods({ foods: f.foods.filter((x) => x.key !== key), composites: f.composites });
};

export function operations(rand: Rng, o: Oracle, server: SimServer, nextId: () => number) {
  const at = (dev: Device) => { const d = new Date(Date.parse('2030-03-01T12:00:00Z') + dev.skewMs); return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`; };
  const meal = (dev: Device, name: string, cal: number): Meal => ({ id: `m${nextId()}`, rev: 0, at: at(dev), name, ...ZERO, cal, q: 100 });
  const add = (dev: Device, m: Meal, date: string) => {
    const day = load(dev, date);
    dev.store.saveDay({ ...day, meals: [...day.meals, m] });
    o.meals.set(m.id!, new Set([m.cal]));
  };
  const table: Record<string, (dev: Device) => void | Promise<void>> = {
    log: (dev) => { const n = nextId(); add(dev, meal(dev, `meal ${n}`, 100 + n), rand.pick(DATES)!); },
    identical: (dev) => {
      const src = rand.pick(liveMeals(dev)); if (!src) return;
      add(dev, { ...src.m, id: `m${nextId()}`, rev: 0 }, src.date);
    },
    delete: (dev) => {
      const src = rand.pick(liveMeals(dev)); if (!src) return;
      const day = load(dev, src.date);
      dev.store.saveDay({ ...day, meals: day.meals.filter((m) => m.id !== src.m.id), deleted: [...day.deleted, src.m.id!] });
      o.deleted.add(src.m.id!);
    },
    edit: (dev) => {
      const src = rand.pick(liveMeals(dev)); if (!src) return;
      const day = load(dev, src.date), cal = 1000 + nextId();
      dev.store.saveDay({ ...day, meals: day.meals.map((m) => (m.id === src.m.id ? { ...m, cal } : m)) });
      o.meals.get(src.m.id!)?.add(cal);
    },
    weigh: (dev) => {
      const date = rand.pick(DATES)!, lb = 150 + nextId() / 10;
      dev.store.saveDay({ ...load(dev, date), weight: { lb, at: at(dev) } });
      (o.weights.get(date) ?? o.weights.set(date, new Set()).get(date)!).add(lb);
    },
    wipeDay: (dev) => {
      const date = rand.pick(DATES)!, day = load(dev, date);
      for (const m of day.meals) o.deleted.add(m.id!);
      o.wipedDays.add(date);
      dev.store.deleteDay(date);
    },
    addFood: (dev) => {
      const key = `food${nextId()}`, f = dev.store.loadFoods();
      dev.store.saveFoods({ foods: [...f.foods, food(key, 1)], composites: f.composites });
      o.foods.set(key, new Set([1]));
    },
    editFood: (dev) => {
      const f = dev.store.loadFoods(), pick = rand.pick(f.foods); if (!pick) return;
      const cal = 100 + nextId();
      dev.store.saveFoods({ foods: f.foods.map((x) => (x.key === pick.key ? food(x.key, cal, x) : x)), composites: f.composites });
      o.foods.get(pick.key)?.add(cal);
    },
    deleteFood: (dev) => {
      const pick = rand.pick(dev.store.loadFoods().foods); if (!pick) return;
      removeFood(dev, pick.key);
      o.foodsDeleted.add(pick.key);
    },
    snapshotFoods: (dev) => { dev.staleFoods = dev.store.loadFoods(); },
    /** Save an edit made against an old copy of the food list: foods added since must survive. */
    staleEdit: (dev) => {
      const old = dev.staleFoods as ReturnType<Device['store']['loadFoods']> | null, pick = old && rand.pick(old.foods);
      if (!old || !pick) return;
      const cal = 100 + nextId();
      dev.store.saveFoods({ foods: old.foods.map((x) => (x.key === pick.key ? food(x.key, cal, x) : x)), composites: old.composites });
      o.foods.get(pick.key)?.add(cal);
    },
    coach: async () => {   // the coach writes a list on the server itself
      const id = `r${nextId()}`;
      o.lists.add(id);
      await server.putList('review', [...o.lists].map((x) => ({ id: x })));
    },
  };
  return { table, names: Object.keys(table), listOk };
}
