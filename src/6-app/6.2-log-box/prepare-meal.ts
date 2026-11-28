// 6.2 log-box — decides whether a typed sentence can be logged, and builds the meal
import type { Meal, Provenance } from '../../0-core/0.1-data-model';
import { price } from '../../1-nutrition/1.1-parser';
import type { FoodTable } from '../../1-nutrition/1.2-food-table';

export interface Prepared {
  meal: Meal;
  sources: { key: string; source: Provenance }[];
  unknown: string[];   // words nothing matched and no amount rides on; logging anyway is the user's call
}

const pad = (n: number) => String(n).padStart(2, '0');

/** A meal ready to log, or the text that could not be priced. Never guesses.
 *  Anything involving a number or a known food blocks logging; only wholly unknown words may be logged anyway. */
export function prepareMeal(text: string, table: FoodTable, now: Date): Prepared | { unmatched: string[] } {
  const clean = text.trim();
  if (!clean) return { unmatched: [] };
  const r = price(clean, table);
  const blocked = r.unmatched.some(u => u.kind !== 'unknown');
  if (blocked || !r.used.length) return { unmatched: r.unmatched.length ? r.unmatched.map(u => u.text) : [clean] };
  const unknown = r.unmatched.map(u => u.text);
  const name = unknown.length ? `${r.label} (not counted: ${unknown.join(', ')})` : r.label;
  return {
    meal: { at: `${pad(now.getHours())}:${pad(now.getMinutes())}`, name, ...r.macros, q: 100 },
    sources: r.used.map(({ key }) => ({ key, source: table.foods.get(key)!.source })),
    unknown,
  };
}
