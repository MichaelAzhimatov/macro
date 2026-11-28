// 1.1 parser — prices one typed sentence against a food table
import { ZERO } from '../../0-core/0.1-data-model';
import type { Macros } from '../../0-core/0.1-data-model';
import type { FoodTable } from '../1.2-food-table';

export interface Used { key: string; text: string }

export interface Priced {
  macros: Macros;
  label: string;        // input with composites expanded to their ingredient lists
  used: Used[];         // what was matched, e.g. { key: "oats", text: "200g oats" }
  unmatched: string[];  // leftover text that carried a quantity, or a per-gram food with no amount
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const alt = (keys: string[]) => `(${keys.map(esc).join('|')})`;
const MODS = '(?:(?:of|cooked|whole|boiled|fried|frozen|fresh)\\s+)*';

/** Composites expand first: in the text to price and in the label to store. */
function expand(text: string, table: FoodTable) {
  let t = text.toLowerCase();
  let label = text;
  for (const k of table.compositeKeys) {
    const re = new RegExp(`\\b${esc(k)}\\b`, 'gi');
    const expands = table.composites.get(k)!;
    t = t.replace(re, ` ${expands.toLowerCase()} `);
    label = label.replace(re, expands);
  }
  return { t, label };
}

/** Text still carrying a quantity once everything known has been consumed. */
const leftovers = (t: string) =>
  (t.replace(/\b(?:and|with|plus)\b|[+,;&]/g, '|').match(/\d+(?:\.\d+)?\s*[a-z][a-z ]*/g) ?? [])
    .map(c => c.trim()).filter(Boolean);

const rounded = (m: Macros): Macros => ({
  cal: Math.round(m.cal), protein: Math.round(m.protein), carb: Math.round(m.carb),
  fat: Math.round(m.fat), sugar: Math.round(m.sugar), fiber: Math.round(m.fiber * 10) / 10,
});

type Consume = (re: RegExp, onHit: (whole: string, ...g: string[]) => void) => void;
type Add = (key: string, qty: number, shown: string) => void;

/** Per-unit foods: counts, "half", bare names. Weights on units are reported, never priced. */
function unitPass(table: FoodTable, consume: Consume, add: Add, unmatched: string[]) {
  if (!table.unitKeys.length) return;
  const key = `\\b${alt(table.unitKeys)}(?:e?s)?\\b`;
  // "80g pita" is a weight we cannot price: report it, never read it as 80 pitas
  consume(new RegExp(`\\d+(?:\\.\\d+)?\\s*(?:g|ml)\\s*${MODS}${key}`, 'g'), (whole) => unmatched.push(whole));
  consume(new RegExp(`(\\d+(?:\\.\\d+)?)(?!\\s*(?:g|ml)\\b)\\s*(?:[a-z]+\\s+){0,2}?${key}`, 'g'),
    (_, q, k) => add(k, parseFloat(q), `${q}x ${k}`));
  consume(new RegExp(`\\bhalf\\s+(?:a\\s+)?${key}`, 'g'), (_, k) => add(k, 0.5, `half ${k}`));
  consume(new RegExp(key, 'g'), (_, k) => add(k, 1, `1x ${k}`));
}

export function price(text: string, table: FoodTable): Priced {
  let { t, label } = expand(text, table);

  const sum = { ...ZERO };
  const used: Used[] = [];
  const unmatched: string[] = [];
  const add = (key: string, qty: number, shown: string) => {
    const m = table.foods.get(key)!.macros;
    for (const n of Object.keys(sum) as (keyof Macros)[]) sum[n] += m[n] * qty;
    used.push({ key, text: shown });
  };
  /** Replace every match with spaces so shorter keys cannot match the same text. */
  const consume = (re: RegExp, onHit: (whole: string, ...g: string[]) => void) => {
    t = t.replace(re, (m, ...g: string[]) => (onHit(m, ...g), ' '.repeat(m.length)));
  };

  if (table.gramKeys.length) {
    consume(new RegExp(`(\\d+(?:\\.\\d+)?)\\s*(g|ml)\\s*${MODS}\\b${alt(table.gramKeys)}\\b`, 'g'),
      (_, q, u, key) => add(key, parseFloat(q), `${q}${u} ${key}`));
  }
  for (const k of table.gramKeys) {
    consume(new RegExp(`(\\d+(?:\\.\\d+)?\\s*)?\\b${esc(k)}\\b`, 'g'), (whole, qty) => {
      const bare = table.foods.get(k)!.bare;
      if (bare && !qty) add(k, bare, `${bare}g ${k}`);
      else unmatched.push(whole.trim());
    });
  }

  unitPass(table, consume, add, unmatched);

  unmatched.push(...leftovers(t));

  const macros = rounded(sum);
  return { macros, label, used, unmatched };
}
