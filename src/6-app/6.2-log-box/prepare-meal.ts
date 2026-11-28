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
 *  An unmatched item with an amount ("3 widgets") blocks logging; bare unknown words only warn. */
export function prepareMeal(text: string, table: FoodTable, now: Date): Prepared | { unmatched: string[] } {
  const clean = text.trim();
  if (!clean) return { unmatched: [] };
  const r = price(clean, table);
  const blocked = r.unmatched.some(u => /[\d½]/.test(u));
  if (blocked || !r.used.length) return { unmatched: r.unmatched.length ? r.unmatched : [clean] };
  return {
    meal: { at: `${pad(now.getHours())}:${pad(now.getMinutes())}`, name: r.label, ...r.macros, q: 100 },
    sources: r.used.map(({ key }) => ({ key, source: table.foods.get(key)!.source })),
    unknown: r.unmatched,
  };
}
