// 1.5 closer — exhaustive search for foods that land the day inside every target
import { ZERO } from '../../0-core/0.1-data-model';
import type { Macros, Targets } from '../../0-core/0.1-data-model';
import { price } from '../1.1-parser';
import type { FoodTable } from '../1.2-food-table';
import { misses, score } from './score';

export interface GridItem { key: string; qty: number[] }   // grams (per-g) or counts (per-unit); 0 = none
export interface Closer { parts: string[]; add: Macros; end: Macros; misses: string[] }
/** proteinMax: a day total above it is scored as a miss (protein is otherwise a floor only). */
export interface CloserOptions { proteinMax?: number }
interface Option { part: string; m: Macros }

const KEYS = Object.keys(ZERO) as (keyof Macros)[];

/** Round for display only: whole numbers, fiber to 1 decimal. */
const show = (m: Macros): Macros =>
  ({ ...Object.fromEntries(KEYS.map(k => [k, Math.round(m[k])])), fiber: Math.round(m.fiber * 10) / 10 }) as unknown as Macros;

/** Price every non-zero quantity of every grid item once. */
function options(grid: GridItem[], table: FoodTable): Option[][] {
  return grid.map(({ key, qty }) => {
    const food = table.foods.get(key.toLowerCase());
    if (!food) throw new Error(`closer: grid item "${key}" is not in the food table`);
    return qty.filter(q => q > 0).map(q => {
      const part = food.per === 'g' ? `${q}g ${key}` : `${q} ${key}`;
      const r = price(part, table);
      if (r.unmatched.length) throw new Error(`closer: cannot price "${part}"`);
      return { part, m: r.exact };
    });
  });
}

export function closers(current: Macros, t: Targets, table: FoodTable, grid: GridItem[], topN = 3, { proteinMax }: CloserOptions = {}): Closer[] {
  if (topN <= 0) return [];
  const opts = options(grid, table);
  const best: (Closer & { s: number })[] = [];
  const seen = new Set<string>();
  const stack: string[] = [];
  const add: Macros = { ...ZERO };

  const leaf = () => {
    if (!stack.length || add.cal < 80) return;
    const end = {} as Macros;
    for (const k of KEYS) end[k] = current[k] + add[k];
    if (Math.abs(end.cal - t.cal) > 180) return;
    const s = score(end, t, stack.length, proteinMax);
    if (best.length >= topN && s >= best[best.length - 1]!.s) return;
    const id = [...stack].sort().join('|');
    if (seen.has(id)) return;
    seen.add(id);
    best.push({ parts: [...stack], add: show(add), end: show(end), misses: misses(end, t), s });
    best.sort((a, b) => a.s - b.s);
    if (best.length > topN) seen.delete([...best.pop()!.parts].sort().join('|'));
  };
  const walk = (i: number) => {
    if (i === opts.length) return leaf();
    walk(i + 1);                                          // skip this item
    for (const o of opts[i]!) {
      if (current.cal + add.cal + o.m.cal > t.cal + 200) continue;   // already too far over
      for (const k of KEYS) add[k] += o.m[k];
      stack.push(o.part);
      walk(i + 1);
      stack.pop();
      for (const k of KEYS) add[k] -= o.m[k];
    }
  };
  walk(0);
  return best.map(({ s: _s, ...c }) => c);
}
