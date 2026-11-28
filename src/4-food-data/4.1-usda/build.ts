// 4.1 usda — reads the raw FDC files (streamed) and writes the slim sqlite
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { readCsv } from './csv';

export interface UsdaSources { branded?: string; sr?: string; foundation?: string }
type Nut = Record<number, number>;
interface Rec { fdc: number; name: string; brand: string; barcode: string | null; serving: number | null; kind: string; n: Nut }

const WANTED = new Set([1003, 1004, 1005, 1079, 2000, 1063, 1008, 2047, 2048]);

/** Streams food_nutrient.csv once, keeping only wanted nutrients of wanted foods. */
async function loadNutrients(path: string, ids: Set<string>): Promise<Map<number, Nut>> {
  const out = new Map<number, Nut>();
  for await (const r of readCsv(path)) {
    const nid = +r.nutrient_id;
    if (!WANTED.has(nid) || !ids.has(r.fdc_id)) continue;
    const fdc = +r.fdc_id;
    (out.get(fdc) ?? out.set(fdc, {}).get(fdc)!)[nid] = +r.amount;
  }
  return out;
}

async function branded(dir: string): Promise<Rec[]> {
  const best = new Map<string, Rec & { stamp: string }>(); // newest record per barcode, slimmed to save memory
  for await (const r of readCsv(join(dir, 'branded_food.csv'))) {
    const key = r.gtin_upc || `id${r.fdc_id}`;
    const stamp = r.modified_date + r.available_date;
    if ((best.get(key)?.stamp ?? '') > stamp) continue;
    best.set(key, {
      fdc: +r.fdc_id, name: '', brand: r.brand_name || r.brand_owner, kind: 'branded', stamp, n: {},
      barcode: r.gtin_upc || null,
      serving: r.serving_size_unit.toLowerCase() === 'g' && r.serving_size ? +r.serving_size : null,
    });
  }
  const recs = new Map([...best.values()].map((r) => [r.fdc, r]));
  const ids = new Set([...recs.keys()].map(String));
  for await (const r of readCsv(join(dir, 'food.csv'))) if (ids.has(r.fdc_id)) recs.get(+r.fdc_id)!.name = r.description;
  const nuts = await loadNutrients(join(dir, 'food_nutrient.csv'), ids);
  for (const [id, n] of nuts) recs.get(id)!.n = n;
  return [...recs.values()];
}

async function srLegacy(dir: string): Promise<Rec[]> {
  const names = new Map<string, string>();
  for await (const r of readCsv(join(dir, 'food.csv'))) names.set(r.fdc_id, r.description);
  const nuts = await loadNutrients(join(dir, 'food_nutrient.csv'), new Set(names.keys()));
  return [...names].map(([id, name]) => ({
    fdc: +id, name, brand: '', barcode: null, serving: null, kind: 'generic', n: nuts.get(+id) ?? {},
  }));
}

function foundation(path: string): Rec[] {
  const foods = JSON.parse(readFileSync(path, 'utf8')).FoundationFoods as {
    fdcId: number; description: string; foodNutrients: { nutrient?: { id: number }; amount?: number }[];
  }[];
  return foods.map((f) => {
    const n: Nut = {};
    for (const x of f.foodNutrients) if (x.nutrient && WANTED.has(x.nutrient.id) && x.amount != null) n[x.nutrient.id] = x.amount;
    return { fdc: f.fdcId, name: f.description, brand: '', barcode: null, serving: null, kind: 'generic', n };
  });
}

export async function buildUsda(src: UsdaSources, out: string): Promise<{ branded: number; generic: number }> {
  rmSync(out, { force: true });
  const db = new DatabaseSync(out);
  db.exec(`create table foods(fdc_id integer primary key, name text, brand text, barcode text, serving_g real,
    cal real, protein real, carb real, fat real, sugar real, fiber real, kind text);
    create virtual table foods_fts using fts5(name, brand, content='foods', content_rowid='rowid');`);
  const ins = db.prepare('insert into foods values (?,?,?,?,?,?,?,?,?,?,?,?)');
  const seen = new Set<string>(); // generic descriptions already taken (foundation first)
  const count = { branded: 0, generic: 0 };
  const groups = [src.foundation ? foundation(src.foundation) : [], src.sr ? await srLegacy(src.sr) : [], src.branded ? await branded(src.branded) : []];
  db.exec('begin');
  for (const r of groups.flat()) {
    const n = r.n;
    const cal = n[1008] ?? n[2047] ?? n[2048];
    if (cal == null || n[1003] == null || !r.name) continue;
    const dup = r.name.toLowerCase();
    if (r.kind === 'generic') { if (seen.has(dup)) continue; seen.add(dup); }
    ins.run(r.fdc, r.name, r.brand, r.barcode, r.serving, cal, n[1003], n[1005] ?? 0, n[1004] ?? 0, n[2000] ?? n[1063] ?? 0, n[1079] ?? 0, r.kind);
    count[r.kind as 'branded' | 'generic']++;
  }
  db.exec('commit');
  db.exec("insert into foods_fts(rowid, name, brand) select rowid, name, brand from foods");
  db.close();
  return count;
}
