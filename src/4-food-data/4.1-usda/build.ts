// 4.1 usda — streams the raw FDC files into sqlite (the disk is the working memory) and slims them
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { readCsv } from './csv';
import { MICRO_KEYS } from '../../0-core/0.1-data-model/index';
import { FDC_COLUMNS, HELPER_COLUMNS } from '../4.5-nutrients/index';

/** Raw data folders/files, and the FDC release date each came from (stored as usda_date). */
export interface UsdaSources {
  branded?: string; sr?: string; foundation?: string;
  releases: { branded: string; sr: string; foundation: string };
}

// nutrient id → column. Fallbacks (1063, 2047, 2048) land in helper columns, merged in finish().
const COL: Record<number, string> = { 1003: 'protein', 1004: 'fat', 1005: 'carb', 1079: 'fiber', 2000: 'sugar', 1063: 'sugar2', 1008: 'cal', 2047: 'cal2', 2048: 'cal3', ...FDC_COLUMNS };   // FDC_COLUMNS: vitamins and minerals (4.5)
const GRAMS = new Set(['g', 'grm', 'gm']); // serving_size_unit spellings meaning grams; ml, mg, IU etc. give NULL
const MACROS = ['cal', 'protein', 'carb', 'fat', 'sugar', 'fiber'];

async function stageBranded(dir: string, release: string, db: DatabaseSync, put: Put): Promise<void> {
  const ins = db.prepare(`insert or ignore into usda_foods(fdc_id, name, brand, barcode, kind, dataset, category, serving_g, serving_text, usda_date, stamp)
    values (?,'',?,?,'branded','branded',?,?,?,'${release}',?)`);
  for await (const r of readCsv(join(dir, 'branded_food.csv'))) {
    const g = GRAMS.has(r.serving_size_unit.toLowerCase()) && r.serving_size ? +r.serving_size : null;
    ins.run(+r.fdc_id, r.brand_name || r.brand_owner || null, r.gtin_upc || null, r.branded_food_category || null, g,
      r.household_serving_fulltext || null, r.modified_date + r.available_date);
  }
  const name = db.prepare('update usda_foods set name = ? where fdc_id = ?');
  for await (const r of readCsv(join(dir, 'food.csv'))) name.run(r.description, +r.fdc_id);
  await put(join(dir, 'food_nutrient.csv'));
}

async function stageSr(dir: string, release: string, db: DatabaseSync, put: Put): Promise<void> {
  const cats = new Map<string, string>();
  for await (const r of readCsv(join(dir, 'food_category.csv'))) cats.set(r.id, r.description);
  const ins = db.prepare(`insert or ignore into usda_foods(fdc_id, name, brand, kind, dataset, category, usda_date, stamp)
    values (?,?,null,'generic','sr_legacy',?,'${release}','b')`);
  for await (const r of readCsv(join(dir, 'food.csv'))) ins.run(+r.fdc_id, r.description, cats.get(r.food_category_id) ?? null);
  await put(join(dir, 'food_nutrient.csv'));
}

function stageFoundation(path: string, release: string, db: DatabaseSync, apply: (fdc: number, nid: number, amt: number) => void): void {
  const foods = JSON.parse(readFileSync(path, 'utf8')).FoundationFoods as {
    fdcId: number; description: string; foodCategory?: { description: string }; foodNutrients: { nutrient?: { id: number }; amount?: number }[];
  }[];
  const ins = db.prepare(`insert or ignore into usda_foods(fdc_id, name, brand, kind, dataset, category, usda_date, stamp)
    values (?,?,null,'generic','foundation',?,'${release}','a')`);
  for (const f of foods) {
    ins.run(f.fdcId, f.description, f.foodCategory?.description ?? null);
    for (const x of f.foodNutrients) if (x.nutrient && x.amount != null) apply(f.fdcId, x.nutrient.id, x.amount);
  }
}

/** Merges fallbacks, drops incomplete foods, then keeps the newest complete record per barcode; clamps negatives. */
function finish(db: DatabaseSync): number {
  // vitamin D from IU (labels) only when µg is missing; folate DFE, else total folate; omega-3 needs ALA (1404, else 1270)
  db.exec(`update usda_foods set cal = coalesce(cal, cal2, cal3), sugar = coalesce(sugar, sugar2), vitD = coalesce(vitD, vitD_iu / 40.0),
      folate = coalesce(folate, folate_total),
      omega3 = case when coalesce(omega3_ala, omega3_ala2) is null then null   -- EPA and DHA alone (often 0) must not make a known value
        else coalesce(omega3_ala, omega3_ala2) + coalesce(omega3_epa, 0) + coalesce(omega3_dha, 0) end;
    delete from usda_foods where cal is null or protein is null or name = '';
    delete from usda_foods where fdc_id in (select fdc_id from (select fdc_id, row_number() over
      (partition by barcode order by stamp desc, fdc_id desc) rn from usda_foods where barcode is not null) where rn > 1);`);
  const sum = MACROS.map((c) => `coalesce(sum(${c} < 0), 0)`).join('+');
  const clamped = (db.prepare(`select ${sum} n from usda_foods`).get() as { n: number }).n;
  // max(NULL, 0) is NULL: a nutrient USDA did not report stays NULL ("loud when unknown")
  db.exec(`update usda_foods set ${[...MACROS, ...MICRO_KEYS].map((c) => `${c} = max(${c}, 0)`).join(', ')};
    delete from usda_foods where fdc_id in (select fdc_id from (select fdc_id, row_number() over
      (partition by lower(name) order by stamp, fdc_id) rn from usda_foods where kind = 'generic') where rn > 1);
    ${HELPER_COLUMNS.map((c) => `alter table usda_foods drop column ${c};`).join(' ')}
    alter table usda_foods drop column stamp; alter table usda_foods drop column cal2; alter table usda_foods drop column cal3; alter table usda_foods drop column sugar2;
    create virtual table usda_foods_fts using fts5(name, brand, content='usda_foods', content_rowid='rowid');
    insert into usda_foods_fts(rowid, name, brand) select rowid, name, brand from usda_foods;`);
  return clamped;
}

export async function buildUsda(src: UsdaSources, out: string) {
  rmSync(out, { force: true });
  const db = new DatabaseSync(out);
  db.exec(`pragma journal_mode = off; pragma synchronous = off;
    create table usda_foods(fdc_id integer primary key, name text, brand text, barcode text, kind text, dataset text,
      category text, serving_g real, serving_text text, cal real, protein real, carb real, fat real, sugar real, fiber real,
      usda_date text, stamp text, cal2 real, cal3 real, sugar2 real,
      ${[...MICRO_KEYS, ...HELPER_COLUMNS].map((c) => `${c} real`).join(', ')});
    begin;`);
  const upd = new Map(Object.entries(COL).map(([id, c]) => [+id, db.prepare(`update usda_foods set ${c} = ? where fdc_id = ?`)]));
  const apply = (fdc: number, nid: number, amt: number) => void upd.get(nid)?.run(amt, fdc);
  const put: Put = async (path) => { for await (const r of readCsv(path)) apply(+r.fdc_id, +r.nutrient_id, +r.amount); };
  if (src.foundation) stageFoundation(src.foundation, src.releases.foundation, db, apply);
  if (src.sr) await stageSr(src.sr, src.releases.sr, db, put);
  if (src.branded) await stageBranded(src.branded, src.releases.branded, db, put);
  db.exec('commit');
  const clamped = finish(db);
  const n = (k: string) => (db.prepare('select count(*) c from usda_foods where kind = ?').get(k) as { c: number }).c;
  const anyNull = ['carb', 'fat', 'sugar', 'fiber'].map((c) => `${c} is null`).join(' or ');
  const missing = (db.prepare(`select count(*) c from usda_foods where ${anyNull}`).get() as { c: number }).c;
  const count = { branded: n('branded'), generic: n('generic'), clamped, missing };
  db.exec('vacuum');
  db.close();
  return count;
}

type Put = (nutrientCsv: string) => Promise<void>;
