// 1.2 food-table — the source of truth for every number: validated lookups (keys and aliases), longest-first
import type { Composite, Food } from '../../0-core/0.1-data-model';

export interface FoodTable {
  foods: Map<string, Food>;  // every key and alias -> its food
  composites: Map<string, string>;
  compositeKeys: string[];   // longest first
  gramKeys: string[];        // per-gram foods, longest first
  unitKeys: string[];        // per-unit foods, longest first
}

const longestFirst = (a: string, b: string) => b.length - a.length || a.localeCompare(b);

/** Build a table, or throw an Error naming the first duplicate key or alias, or a negative macro. */
export function makeTable(foods: Food[], composites: Composite[]): FoodTable {
  const foodMap = new Map<string, Food>();
  const compMap = new Map<string, string>();
  const seen = new Set<string>();
  const claim = (key: string) => {
    const k = key.toLowerCase();
    if (seen.has(k)) throw new Error(`food table: duplicate key "${k}"`);
    seen.add(k);
    return k;
  };
  for (const f of foods) {
    for (const [name, v] of Object.entries(f.macros)) {
      if (!Number.isFinite(v)) throw new Error(`food table: "${f.key}" has invalid ${name} (${v})`);
      if (v < 0) throw new Error(`food table: "${f.key}" has negative ${name} (${v})`);
    }
    if (f.bare !== undefined && !(Number.isFinite(f.bare) && f.bare > 0)) {
      throw new Error(`food table: "${f.key}" has invalid bare (${f.bare})`);
    }
    for (const name of [f.key, ...(f.aliases ?? [])]) foodMap.set(claim(name), f);
  }
  for (const c of composites) compMap.set(claim(c.key), c.expands);
  const keysOf = (per: Food['per']) =>
    [...foodMap].filter(([, f]) => f.per === per).map(([k]) => k).sort(longestFirst);
  return {
    foods: foodMap,
    composites: compMap,
    compositeKeys: [...compMap.keys()].sort(longestFirst),
    gramKeys: keysOf('g'),
    unitKeys: keysOf('unit'),
  };
}
