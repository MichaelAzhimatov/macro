// 4.1 usda — ranked search over the slim database, and row → Food conversion
import type { DatabaseSync } from 'node:sqlite';
import type { Food } from '../../0-core/0.1-data-model';

export interface UsdaRow {
  fdc_id: number; name: string; brand: string; barcode: string | null; serving_g: number | null;
  cal: number; protein: number; carb: number; fat: number; sugar: number; fiber: number;
  kind: 'branded' | 'generic';
}

/** FTS relevance, with generic foods and foods whose brand is named in the query first. */
export function searchUsda(db: DatabaseSync, query: string, limit = 10): UsdaRow[] {
  const words = query.toLowerCase().match(/[a-z0-9]+/g) ?? [];
  if (!words.length) return [];
  const match = words.map((w) => `"${w}"*`).join(' ');
  return db.prepare(
    `select f.* from foods_fts join foods f on f.rowid = foods_fts.rowid
     where foods_fts match ?
     order by (f.kind = 'generic' or (f.brand <> '' and instr(?, lower(f.brand)) > 0)) desc, bm25(foods_fts)
     limit ?`,
  ).all(match, words.join(' '), limit) as unknown as UsdaRow[];
}

export function toFood(r: UsdaRow, key: string): Food {
  const d = (n: number) => n / 100;
  return {
    key, per: 'g', source: 'usda',
    macros: { cal: d(r.cal), protein: d(r.protein), carb: d(r.carb), fat: d(r.fat), sugar: d(r.sugar), fiber: d(r.fiber) },
  };
}
