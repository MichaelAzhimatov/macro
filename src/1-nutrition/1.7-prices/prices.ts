// 1.7 prices — price rows from receipts or manual entry: validation, current price, meal cost
import { validateList, asObj, text, optText, isoDate, oneOf } from '../../0-core/0.3-import-export';

export type PriceUnit = 'g' | 'ml' | 'each';
export interface PriceRow {
  id: string;
  food_key: string;
  date: string;
  store: string;
  price: number;
  amount: number;
  unit: PriceUnit;
  per_100: number;          // per 100 g / 100 ml, or per item for 'each'; always recomputed
  source: 'receipt' | 'manual';
  receipt_id?: string;
}

const positive = (o: Record<string, unknown>, k: string): number => {
  const v = o[k];
  if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0) throw new Error(`${k} must be a number above 0`);
  return v;
};

export const validatePrices = (raw: unknown) =>
  validateList<PriceRow>(raw, (r) => {
    const o = asObj(r);
    const price = positive(o, 'price');
    const amount = positive(o, 'amount');
    const unit = oneOf(o, 'unit', ['g', 'ml', 'each']);
    const receipt_id = optText(o, 'receipt_id', undefined);
    const per_100 = unit === 'each' ? price / amount : (price / amount) * 100;
    if (!Number.isFinite(per_100)) throw new Error('price per amount is not a finite number');
    return {
      id: text(o, 'id'), food_key: text(o, 'food_key').trim().toLowerCase(), date: isoDate(o, 'date')!, store: text(o, 'store'),
      price, amount, unit, per_100,
      source: oneOf(o, 'source', ['receipt', 'manual']), ...(receipt_id === undefined ? {} : { receipt_id }),
    };
  });

const norm = (key: string) => key.trim().toLowerCase();

/** Newest row for a food (optionally only in one unit); on equal dates the later row in the array wins. */
export function currentPrice(rows: PriceRow[], food_key: string, unit?: PriceUnit): PriceRow | null {
  const key = norm(food_key);
  let best: PriceRow | null = null;
  for (const r of rows) if (r.food_key === key && (!unit || r.unit === unit) && (!best || r.date >= best.date)) best = r;
  return best;
}

export interface Part { key: string; amount: number; unit: PriceUnit }

/** Cost of meal parts, each priced from the newest row in its own unit. Unknown foods, units with no price
 *  and bad amounts go to `unpriced`; nothing is guessed. */
export function costOf(parts: Part[], rows: PriceRow[]): { total: number; priced: { key: string; cost: number }[]; unpriced: string[] } {
  const priced: { key: string; cost: number }[] = [];
  const unpriced: string[] = [];
  for (const p of parts) {
    const row = currentPrice(rows, p.key, p.unit);
    if (!row || !Number.isFinite(p.amount) || p.amount <= 0) { unpriced.push(p.key); continue; }
    priced.push({ key: p.key, cost: p.unit === 'each' ? p.amount * row.per_100 : (p.amount * row.per_100) / 100 });
  }
  const total = Math.round(priced.reduce((s, x) => s + x.cost, 0) * 100) / 100;
  return { total, priced, unpriced };
}
