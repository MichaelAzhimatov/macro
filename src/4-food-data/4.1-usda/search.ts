// 4.1 usda — ranked search over the slim database, and row → Food conversion
import type { DatabaseSync } from 'node:sqlite';
import type { Food } from '../../0-core/0.1-data-model';

export interface UsdaRow {
  fdc_id: number; name: string; brand: string; barcode: string | null; dataset: string; category: string | null;
  serving_g: number | null; serving_text: string | null; usda_date: string;
  cal: number; protein: number; carb: number; fat: number; sugar: number; fiber: number;
  kind: 'branded' | 'generic';
}

const words = (s: string) => s.toLowerCase().match(/[a-z0-9]+/g) ?? [];

/** 0: name is exactly the query words (any order); 1: it leads with them; 2: has them all as whole words; 3: otherwise. */
function tier(name: string, q: string[]): number {
  const toks = words(name);
  const want = new Set(q);
  const have = new Set(toks);
  if (![...want].every((x) => have.has(x))) return 3;
  if (have.size === want.size) return 0;
  return toks.slice(0, want.size).every((t) => want.has(t)) && new Set(toks.slice(0, want.size)).size === want.size ? 1 : 2;
}

/** Order: generic or brand-named first, then exact-name match, FTS relevance, shorter name. */
export function searchUsda(db: DatabaseSync, query: string, limit = 10): UsdaRow[] {
  const q = words(query);
  if (!q.length) return [];
  const match = q.map((w) => `"${w}"*`).join(' ');
  const pool = (where: string) => db.prepare(
    `select f.*, bm25(usda_foods_fts) as rank from usda_foods_fts join usda_foods f on f.rowid = usda_foods_fts.rowid
     where usda_foods_fts match ? ${where} order by rank limit 150`,
  ).all(match) as unknown as (UsdaRow & { rank: number })[];
  // generics get their own pool so short branded names cannot crowd them out
  const rows = new Map([...pool(''), ...pool("and f.kind = 'generic'")].map((r) => [r.fdc_id, r]));
  const first = (r: UsdaRow) => r.kind === 'generic' || (r.brand !== '' && q.join(' ').includes(r.brand.toLowerCase())) ? 0 : 1;
  return [...rows.values()]
    .map((r) => ({ r, k: [first(r), tier(r.name, q)] as const }))
    .sort((a, b) => a.k[0] - b.k[0] || a.k[1] - b.k[1] || a.r.rank - b.r.rank || a.r.name.length - b.r.name.length)
    .slice(0, limit)
    .map(({ r: { rank: _rank, ...row } }) => row);
}

export function toFood(r: UsdaRow, key: string): Food {
  const d = (n: number) => n / 100;
  return {
    key, per: 'g', source: 'usda',
    macros: { cal: d(r.cal), protein: d(r.protein), carb: d(r.carb), fat: d(r.fat), sugar: d(r.sugar), fiber: d(r.fiber) },
  };
}
