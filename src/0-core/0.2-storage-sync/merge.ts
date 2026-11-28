// 0.2 storage-sync — merging two copies of the same record without clocks; the same answer on every device, in any order
import type { Day, Exercise, Meal, Revs, Food, Composite, Targets } from '../0.1-data-model';

export type Revisioned<T> = T & { rev?: number };
export interface FoodsRecord { foods: Revisioned<Food>[]; composites: Revisioned<Composite>[]; deleted?: Record<string, number> }

/** A delete outranks any ordinary run of edits; adding the food again later (rev above the tombstone) outranks the delete. */
export const DELETE_JUMP = 1_000_000;

/** JSON text with keys in a fixed order, so equal data always gives equal text. */
export const canon = (v: unknown): string =>
  JSON.stringify(v, (_k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));
const j = canon;
/** The higher rev wins. Same rev: the larger JSON text, so every device picks the same copy. */
export function pick<T extends { rev?: number }>(a: T, b: T): T {
  const ra = a.rev ?? 0, rb = b.rev ?? 0;
  return ra !== rb ? (ra > rb ? a : b) : j(a) >= j(b) ? a : b;
}

function byId<T extends { id?: string; rev?: number; at: string | null }>(a: T[], b: T[], dead: Set<string>): T[] {
  const m = new Map<string, T>();
  for (const x of [...a, ...b]) { const old = m.get(x.id!); m.set(x.id!, old ? pick(old, x) : x); }
  return [...m.values()].filter((x) => !dead.has(x.id!))
    .sort((p, q) => (p.at ?? '99:99').localeCompare(q.at ?? '99:99') || p.id!.localeCompare(q.id!));
}

/** Each group of a day's fields travels with its own rev. */
export const GROUPS: { [G in keyof Revs]: (d: Day) => Partial<Day> } = {
  weight: (d) => ({ weight: d.weight }), sleep: (d) => ({ sleep: d.sleep }), body: (d) => ({ body: d.body, bodyAt: d.bodyAt }),
  session: (d) => ({ session: d.session }), notes: (d) => ({ notes: d.notes }),
};

/** Meals and exercises: everything on either side, minus anything either side deleted. Fields: the newer group wins. */
export function mergeDay(a: Day, b: Day): Day {
  const out: Day = { ...a, deleted: [...new Set([...a.deleted, ...b.deleted])].sort() };
  const dead = new Set(out.deleted);
  out.meals = byId<Meal>(a.meals, b.meals, dead);
  out.training = byId<Exercise>(a.training, b.training, dead);
  for (const g of Object.keys(GROUPS) as (keyof Revs)[]) {
    const [ra, rb] = [a.revs[g], b.revs[g]];
    const win = ra !== rb ? (ra > rb ? a : b) : j(GROUPS[g](a)) >= j(GROUPS[g](b)) ? a : b;
    Object.assign(out, GROUPS[g](win));
    out.revs = { ...out.revs, [g]: Math.max(ra, rb) };
  }
  return out;
}

/** Two keys are the same food when they match after trim, lower case and collapsed spaces (the food table's rule). */
export const normKey = (k: string): string => k.trim().toLowerCase().replace(/\s+/g, ' ');

const byKey = <T extends { key: string; rev?: number }>(a: T[], b: T[], dead: (k: string) => number): T[] => {
  const m = new Map<string, T>();
  for (const x of [...a, ...b]) { const k = normKey(x.key), old = m.get(k); m.set(k, old ? pick(old, x) : x); }
  return [...m.values()].filter((x) => (x.rev ?? 0) > dead(x.key)).sort((p, q) => normKey(p.key).localeCompare(normKey(q.key)));
};

/** Foods and standard meals by key; a deleted food stays gone until it is added again with a higher rev. */
export function mergeFoods(a: FoodsRecord, b: FoodsRecord): FoodsRecord {
  const deleted: Record<string, number> = {};
  for (const [k, v] of [...Object.entries(a.deleted ?? {}), ...Object.entries(b.deleted ?? {})]) {
    const key = `f:${normKey(k.slice(2))}`;
    deleted[key] = Math.max(deleted[key] ?? -1, v);
  }
  const tomb = (k: string) => deleted[`f:${normKey(k)}`] ?? -1;
  return {
    foods: byKey(a.foods, b.foods, tomb), composites: byKey(a.composites, b.composites, () => -1),
    deleted: Object.fromEntries(Object.entries(deleted).sort(([x], [y]) => x.localeCompare(y))),
  };
}

export const mergeTargets = (a: Revisioned<Targets> | null, b: Revisioned<Targets> | null) => (a && b ? pick(a, b) : a ?? b);
