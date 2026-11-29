// 1.1 parser — prices one typed sentence against a food table
import { ZERO } from '../../0-core/0.1-data-model';
import type { Macros } from '../../0-core/0.1-data-model';
import type { FoodTable } from '../1.2-food-table';

/** `amount` is the quantity the food was priced at: grams (or ml) for per-gram foods, items for per-unit foods. */
export interface Used { key: string; text: string; amount: number }

/** quantity: carries a number; no-amount: a known food with no usable amount; unknown: words nothing matched. */
export interface Unmatched { text: string; kind: 'quantity' | 'no-amount' | 'unknown' }

export interface Priced {
  macros: Macros;       // rounded for display
  exact: Macros;        // unrounded, for arithmetic (e.g. summing options in 1.5)
  label: string;        // input with composites expanded to their ingredient lists
  used: Used[];         // what was matched, e.g. { key: "oats", text: "200g oats" }
  unmatched: Unmatched[];   // everything that could not be priced, never swallowed
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Keys as a regex alternation; a key ending in consonant+y also matches its "ies" plural. */
const words = (keys: string[]) =>
  keys.map(k => (/[^aeiou]y$/.test(k) ? `${esc(k.slice(0, -1))}(?:y|ies)` : esc(k))).join('|');
const MODS = '(?:(?:of|cooked|whole|boiled|fried|frozen|fresh)\\s+)*';
/** The ONLY words that may sit next to a food without being a food: joiners, cooking, serving, meal and time words. */
const WORDS = [
  'and', 'with', 'plus', 'for', 'of', 'a', 'an', 'the', 'had', 'ate', 'some',
  'scrambled', 'fried', 'cooked', 'boiled', 'grilled', 'baked', 'roasted', 'steamed', 'raw', 'fresh', 'plain',
  'on', 'in', 'over', 'into',
  'breakfast', 'lunch', 'dinner', 'snack', 'today', 'yesterday', 'morning', 'night',
].join('|');
const FILLER = '(?:(?!(?:and|with|plus)\\b)[a-z]+\\s+){0,2}?';
const NUM = '(\\d+\\s*/\\s*\\d+|\\d+(?:\\.\\d+)?|½)';
/** Words that state an amount (or negate one): a miss containing one is a quantity miss, so it blocks logging. */
const NUMBER_WORDS = [
  'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
  'dozen', 'couple', 'double', 'few', 'half', 'no',
].join('|');
const QUANTITY = new RegExp(`[\\d½]|\\b(?:${NUMBER_WORDS})\\b`);
const NUMBER_PHRASE = /(?:\d+(?:[./]\d+)*|½)\s*(?:[a-z][a-z ]*)?/g;
const WEIGHT = '\\d+(?:\\.\\d+)?\\s*(?:g|ml)';

/** "1/2", "½", "2.5" as a number. */
const qty = (s: string) => {
  if (s === '½') return 0.5;
  const [a = '', b] = s.split('/');
  return b === undefined ? parseFloat(a) : parseFloat(a) / parseFloat(b);
};

/** A food key, optional plural, then a captured unknown word glued on ("egg yolks"). Last group is that tail. */
const keyRe = (keys: string[], table: FoodTable) =>
  `\\b(${words(keys)})(?:e?s)?\\b(\\s+(?!(?:${WORDS}|${words([...table.foods.keys()])})(?:e?s)?\\b)[a-z]+)?`;

/** Composites expand first: in the text to price and in the label to store. */
function expand(text: string, table: FoodTable) {
  let t = text.toLowerCase();
  let label = text;
  for (const k of table.compositeKeys) {
    const re = new RegExp(`\\b${esc(k)}\\b`, 'gi');
    const expands = table.composites.get(k)!;
    t = t.replace(re, () => ` ${expands.toLowerCase()} `);
    label = label.replace(re, () => expands);
  }
  return { t, label };
}

/** A miss, classed by whether it carries a number and whether a known food is involved. */
const miss = (text: string, knownFood: boolean): Unmatched => ({
  text: text.trim(),
  kind: QUANTITY.test(text) ? 'quantity' : knownFood ? 'no-amount' : 'unknown',
});

/** What is left once everything known is consumed: number phrases, then any unknown word(s). */
function leftovers(t: string, table: FoodTable): Unmatched[] {
  const s = t.replace(/\b(?:and|with|plus)\b|[+,;&]/g, '|');
  const phrases = s.match(NUMBER_PHRASE) ?? [];
  const known = new RegExp(`\\b(?:(?:${words([...table.foods.keys()])})(?:e?s)?|${WORDS})\\b`, 'g');
  const unknown = s.replace(NUMBER_PHRASE, '|').replace(known, '|').match(/[a-z]+(?: [a-z]+)*/g) ?? [];
  return [...phrases, ...unknown].map(c => miss(c, false)).filter(u => u.text);
}

const rounded = (m: Macros): Macros => ({
  cal: Math.round(m.cal), protein: Math.round(m.protein), carb: Math.round(m.carb),
  fat: Math.round(m.fat), sugar: Math.round(m.sugar), fiber: Math.round(m.fiber * 10) / 10,
});

type Consume = (re: RegExp, onHit: (whole: string, ...g: string[]) => void) => void;
type Add = (key: string, qty: number, shown: string) => void;

/** Per-unit foods: counts, fractions, "half", bare names. Weights on units are reported, never priced. */
function unitPass(table: FoodTable, consume: Consume, add: Add, unmatched: Unmatched[]) {
  if (!table.unitKeys.length) return;
  const key = keyRe(table.unitKeys, table);
  // "80g pita" is a weight we cannot price: report it, never read it as 80 pitas
  consume(new RegExp(`${WEIGHT}\\s*${MODS}${key}`, 'g'), (whole) => unmatched.push(miss(whole, true)));
  consume(new RegExp(`${NUM}(?!\\s*(?:g|ml)\\b)\\s*${FILLER}${key}`, 'g'),
    (_, q, k) => add(k, qty(q!), `${q} ${k}`));
  consume(new RegExp(`\\bhalf\\s+(?:an?\\s+)?${key}`, 'g'), (_, k) => add(k, 0.5, `half ${k}`));
  consume(new RegExp(key, 'g'), (_, k) => add(k, 1, `1 ${k}`));
}

/** Per-gram foods: an explicit g/ml amount, else the food's bare grams, else reported. */
function gramPass(table: FoodTable, consume: Consume, add: Add, unmatched: Unmatched[]) {
  if (!table.gramKeys.length) return;
  consume(new RegExp(`(\\d+(?:\\.\\d+)?)\\s*(g|ml)\\s*${MODS}${keyRe(table.gramKeys, table)}`, 'g'),
    (_, q, u, key) => add(key!, parseFloat(q!), `${q}${u} ${key}`));
  for (const k of table.gramKeys) {
    consume(new RegExp(`(\\d+(?:\\.\\d+)?\\s*)?${keyRe([k], table)}`, 'g'), (whole, num) => {
      const bare = table.foods.get(k)!.bare;
      if (bare && !num) add(k, bare, `${bare}g ${k}`);
      else unmatched.push(miss(whole, true));
    });
  }
}

export function price(text: string, table: FoodTable): Priced {
  let { t, label } = expand(text, table);
  const sum = { ...ZERO };
  const used: Used[] = [];
  const unmatched: Unmatched[] = [];
  const add: Add = (key, q, shown) => {
    if (!(q > 0 && Number.isFinite(q))) return void unmatched.push(miss(shown, true));
    const food = table.foods.get(key) ?? table.foods.get(key.replace(/ies$/, 'y'))!;
    for (const n of Object.keys(sum) as (keyof Macros)[]) sum[n] += food.macros[n] * q;
    used.push({ key: food.key.toLowerCase(), text: shown, amount: q });
  };
  /** Replace every match with spaces so shorter keys cannot match the same text. */
  const consume: Consume = (re, onHit) => {
    t = t.replace(re, (m, ...g: unknown[]) => {
      const groups = g.slice(0, -2) as (string | undefined)[];
      if (groups.pop()) unmatched.push(miss(m, true));   // glued-on unknown word: report the phrase
      else onHit(m, ...(groups as string[]));
      return ' '.repeat(m.length);
    });
  };
  gramPass(table, consume, add, unmatched);
  unitPass(table, consume, add, unmatched);
  unmatched.push(...leftovers(t, table));
  return { macros: rounded(sum), exact: sum, label, used, unmatched };
}
