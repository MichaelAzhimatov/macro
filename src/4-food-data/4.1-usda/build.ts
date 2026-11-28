// 4.1 usda — streams the raw FDC files into sqlite (the disk is the working memory) and slims them
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { readCsv } from './csv';

export interface UsdaSources { branded?: string; sr?: string; foundation?: string }

// nutrient id → column. Fallbacks (1063, 2047, 2048) land in helper columns, merged in finish().
const COL: Record<number, string> = { 1003: 'protein', 1004: 'fat', 1005: 'carb', 1079: 'fiber', 2000: 'sugar', 1063: 'sugar2', 1008: 'cal', 2047: 'cal2', 2048: 'cal3' };
const RELEASE = '2026-10-29'; // FDC release the raw files come from
const MACROS = ['cal', 'protein', 'carb', 'fat', 'sugar', 'fiber'];

async function stageBranded(dir: string, db: DatabaseSync, put: Put): Promise<void> {
  const ins = db.prepare(`insert or ignore into usda_foods(fdc_id, name, brand, barcode, kind, dataset, category, serving_g, serving_text, usda_date, stamp)
    values (?,'',?,?,'branded','branded',?,?,?,?,?)`);
  for await (const r of readCsv(join(dir, 'branded_food.csv'))) {
    const g = r.serving_size_unit.toLowerCase() === 'g' && r.serving_size ? +r.serving_size : null;
    ins.run(+r.fdc_id, r.brand_name || r.brand_owner, r.gtin_upc || null, r.branded_food_category || null, g,
      r.household_serving_fulltext || null, r.modified_date || r.available_date || RELEASE, r.modified_date + r.available_date);
  }
  const name = db.prepare('update usda_foods set name = ? where fdc_id = ?');
  for await (const r of readCsv(join(dir, 'food.csv'))) name.run(r.description, +r.fdc_id);
  await put(join(dir, 'food_nutrient.csv'));
}

async function stageSr(dir: string, db: DatabaseSync, put: Put): Promise<void> {
  const cats = new Map<string, string>();
  for await (const r of readCsv(join(dir, 'food_category.csv'))) cats.set(r.id, r.description);
  const ins = db.prepare(`insert or ignore into usda_foods(fdc_id, name, brand, kind, dataset, category, usda_date, stamp)
    values (?,?,null,'generic','sr_legacy',?,'${RELEASE}','b')`);
  for await (const r of readCsv(join(dir, 'food.csv'))) ins.run(+r.fdc_id, r.description, cats.get(r.food_category_id) ?? null);
  await put(join(dir, 'food_nutrient.csv'));
}

function stageFoundation(path: string, db: DatabaseSync, apply: (fdc: number, nid: number, amt: number) => void): void {
  const foods = JSON.parse(readFileSync(path, 'utf8')).FoundationFoods as {
    fdcId: number; description: string; foodCategory?: { description: string }; foodNutrients: { nutrient?: { id: number }; amount?: number }[];
  }[];
  const ins = db.prepare(`insert or ignore into usda_foods(fdc_id, name, brand, kind, dataset, category, usda_date, stamp)
    values (?,?,null,'generic','foundation',?,'${RELEASE}','a')`);
  for (const f of foods) {
    ins.run(f.fdcId, f.description, f.foodCategory?.description ?? null);
    for (const x of f.foodNutrients) if (x.nutrient && x.amount != null) apply(f.fdcId, x.nutrient.id, x.amount);
  }
}

/** Keeps the newest record per barcode, merges fallbacks, drops incomplete foods, clamps negatives, dedupes generics. */
function finish(db: DatabaseSync): number {
  db.exec(`delete from usda_foods where fdc_id in (select fdc_id from (select fdc_id, row_number() over
      (partition by barcode order by stamp desc, fdc_id desc) rn from usda_foods where barcode is not null) where rn > 1);
    update usda_foods set cal = coalesce(cal, cal2, cal3), sugar = coalesce(sugar, sugar2);
    delete from usda_foods where cal is null or protein is null or name = '';`);
  const q = (f: (c: string) => string) => MACROS.map(f).join('+');
  const clamped = (db.prepare(`select ${q((c) => `coalesce(sum(${c} < 0), 0)`)} n from usda_foods`).get() as { n: number }).n;
  db.exec(`update usda_foods set ${MACROS.map((c) => `${c} = max(coalesce(${c}, 0), 0)`).join(', ')};
    delete from usda_foods where fdc_id in (select fdc_id from (select fdc_id, row_number() over
      (partition by lower(name) order by stamp, fdc_id) rn from usda_foods where kind = 'generic') where rn > 1);
    alter table usda_foods drop column stamp; alter table usda_foods drop column cal2; alter table usda_foods drop column cal3; alter table usda_foods drop column sugar2;
    create virtual table usda_foods_fts using fts5(name, brand, content='foods', content_rowid='rowid');
    insert into usda_foods_fts(rowid, name, brand) select rowid, name, brand from usda_foods;`);
  return clamped;
}

export async function buildUsda(src: UsdaSources, out: string) {
  rmSync(out, { force: true });
  const db = new DatabaseSync(out);
  db.exec(`pragma journal_mode = off; pragma synchronous = off;
    create table usda_foods(fdc_id integer primary key, name text, brand text, barcode text, kind text, dataset text,
      category text, serving_g real, serving_text text, cal real, protein real, carb real, fat real, sugar real, fiber real,
      usda_date text, stamp text, cal2 real, cal3 real, sugar2 real);
    begin;`);
  const upd = new Map(Object.entries(COL).map(([id, c]) => [+id, db.prepare(`update usda_foods set ${c} = ? where fdc_id = ?`)]));
  const apply = (fdc: number, nid: number, amt: number) => void upd.get(nid)?.run(amt, fdc);
  const put: Put = async (path) => { for await (const r of readCsv(path)) apply(+r.fdc_id, +r.nutrient_id, +r.amount); };
  if (src.foundation) stageFoundation(src.foundation, db, apply);
  if (src.sr) await stageSr(src.sr, db, put);
  if (src.branded) await stageBranded(src.branded, db, put);
  db.exec('commit');
  const clamped = finish(db);
  const n = (k: string) => (db.prepare('select count(*) c from usda_foods where kind = ?').get(k) as { c: number }).c;
  const count = { branded: n('branded'), generic: n('generic'), clamped };
  db.exec('vacuum');
  db.close();
  return count;
}

type Put = (nutrientCsv: string) => Promise<void>;
