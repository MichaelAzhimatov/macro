// 4.1 usda — ranked search over the slim database, and row → Food conversion
import type { Db } from './db';
import { MICRO_KEYS, type Food, type MicroKey, type Micros } from '../../0-core/0.1-data-model';

export type UsdaRow = {
  fdc_id: number; name: string; brand: string | null; barcode: string | null; dataset: string; category: string | null;
  serving_g: number | null; serving_text: string | null; usda_date: string;
  cal: number; protein: number; carb: number | null; fat: number | null; sugar: number | null; fiber: number | null;
  kind: 'branded' | 'generic';
} & Partial<Record<MicroKey, number | null>>;   // vitamins and minerals per 100 g; null or absent = USDA did not report it

const STOP = new Set(['and', 'or', 'of', 'the', 'with', 'a', 'an']);
/** Lowercase words with accents stripped ("Crème" → "creme"). */
const tokens = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().match(/[a-z0-9]+/g) ?? [];
/** Search terms: no stop words, no single characters. */
const terms = (s: string) => tokens(s).filter((t) => t.length > 1 && !STOP.has(t));

/** 0: name is exactly the query words (any order); 1: it leads with them; 2: has them all as whole words; 3: otherwise. */
function tier(name: string, q: string[]): number {
  const toks = tokens(name);
  const want = new Set(q);
  const have = new Set(toks);
  if (![...want].every((x) => have.has(x))) return 3;
  if (have.size === want.size) return 0;
  return toks.slice(0, want.size).every((t) => want.has(t)) && new Set(toks.slice(0, want.size)).size === want.size ? 1 : 2;
}

/** Order: generic or brand-named first, then exact-name match, FTS relevance, shorter name. */
export async function searchUsda(db: Db, query: string, limit = 10): Promise<UsdaRow[]> {
  const q = terms(query);
  if (!q.length) return [];
  const match = q.map((w) => `"${w}"*`).join(' ');
  const pool = (where: string) => db.all<UsdaRow & { rank: number }>(
    `select f.*, bm25(usda_foods_fts) as rank from usda_foods_fts join usda_foods f on f.rowid = usda_foods_fts.rowid
     where usda_foods_fts match ? ${where} order by rank limit 150`,
    [match],
  );
  // generics get their own pool so short branded names cannot crowd them out
  const rows = new Map([...(await pool('')), ...(await pool("and f.kind = 'generic'"))].map((r) => [r.fdc_id, r]));
  const named = new Set(q);
  const brandNamed = (r: UsdaRow) => { const b = terms(r.brand ?? ''); return b.length > 0 && b.every((t) => named.has(t)); };
  const first = (r: UsdaRow) => r.kind === 'generic' || brandNamed(r) ? 0 : 1;
  return [...rows.values()]
    .map((r) => ({ r, k: [first(r), tier(r.name, q)] as const }))
    .sort((a, b) => a.k[0] - b.k[0] || a.k[1] - b.k[1] || a.r.rank - b.r.rank || a.r.name.length - b.r.name.length)
    .slice(0, limit)
    .map(({ r: { rank: _rank, ...row } }) => row);
}

/** Per-gram Food; nutrients USDA did not report become 0 and are named in `missing` so the UI can warn. */
export function toFood(r: UsdaRow, key: string): { food: Food; missing: string[] } {
  const missing: string[] = [];
  const d = (name: string, n: number | null) => { if (n == null) missing.push(name); return (n ?? 0) / 100; };
  const macros = { cal: d('cal', r.cal), protein: d('protein', r.protein), carb: d('carb', r.carb), fat: d('fat', r.fat), sugar: d('sugar', r.sugar), fiber: d('fiber', r.fiber) };
  const micros: Micros = {};   // only what USDA reported: unknown stays absent, never 0
  for (const k of MICRO_KEYS) { const v = r[k]; if (typeof v === 'number' && Number.isFinite(v) && v >= 0) micros[k] = v / 100; }
  return { food: { key, per: 'g', source: 'usda', macros, ...(Object.keys(micros).length ? { micros } : {}) }, missing };
}
