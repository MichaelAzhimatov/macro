// 4.1 usda — build the sqlite from tiny fixtures, then search and convert
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeAll, expect, it } from 'vitest';
import { buildUsda, searchUsda, toFood } from './index';

const fx = join(__dirname, 'fixtures');
let db: DatabaseSync;
let counts: { clamped: number };
beforeAll(async () => {
  const out = join(mkdtempSync(join(tmpdir(), 'usda-')), 'u.sqlite');
  counts = await buildUsda({ branded: join(fx, 'branded'), sr: join(fx, 'sr'), foundation: join(fx, 'foundation.json') }, out);
  db = new DatabaseSync(out);
});

it('keeps newest per barcode, skips foods missing energy or protein, dedupes generic', () => {
  const n = (k: string) => (db.prepare('select count(*) c from usda_foods where kind=?').get(k) as { c: number }).c;
  expect(n('branded')).toBe(3); // fdc 1 superseded by 2; fdc 4 has no energy
  expect(n('generic')).toBe(5); // foundation oats wins over SR oats; 901 has no energy; SR milk, cheese, two chickens
  expect((db.prepare("select carb from usda_foods where fdc_id=14").get() as { carb: number }).carb).toBe(0); // negative clamped
  expect(counts.clamped).toBe(1);
  const oats = db.prepare("select * from usda_foods where name='Oats, rolled'").all() as { fdc_id: number; cal: number }[];
  expect(oats).toHaveLength(1);
  expect(oats[0]!.fdc_id).toBe(900);
  expect(oats[0]!.cal).toBe(379); // fell back to energy id 2047
});

it('searches by brand + name, falls back to 1063 sugar and nulls ml servings', () => {
  const r = searchUsda(db, 'chobani greek');
  expect(r.map((x) => x.fdc_id)).toEqual([2]);
  expect(r[0]).toMatchObject({ brand: 'Chobani', barcode: '111', serving_g: 170, sugar: 3.2 });
  expect(searchUsda(db, "siggi's skyr")[0]!).toMatchObject({ sugar: 7 });
  expect(searchUsda(db, 'orange')[0]!.serving_g).toBeNull();
  expect(searchUsda(db, 'skyr vanilla')[0]!.fdc_id).toBe(3);
});

it('ranks generic foods first and respects limit', () => {
  expect(searchUsda(db, 'milk')[0]!.kind).toBe('generic');
  expect(searchUsda(db, 'greek yogurt chobani', 1)).toHaveLength(1);
  expect(searchUsda(db, '"*()')).toEqual([]);
});

it('fills dataset, category, serving text and date', () => {
  const row = (id: number) => db.prepare('select * from usda_foods where fdc_id = ?').get(id);
  expect(row(2)).toMatchObject({ dataset: 'branded', category: 'Yogurt', serving_text: '1 container (170 g)', usda_date: '2021-01-01' });
  expect(row(900)).toMatchObject({ brand: null, dataset: 'foundation', category: 'Cereal Grains and Pasta', usda_date: '2026-10-29' });
  expect(row(11)).toMatchObject({ dataset: 'sr_legacy', category: 'Dairy and Egg Products', serving_text: null });
});

it('ranks the plain food above a food merely containing the words', () => {
  expect(searchUsda(db, 'whole milk')[0]?.name).toBe('Milk, whole');
  expect(searchUsda(db, 'chicken thigh')[0]?.name).toBe('Chicken, thigh, boneless, skinless, raw');
});

it('converts a row to a per-gram Food', () => {
  const f = toFood(searchUsda(db, 'whole milk')[0]!, 'whole milk');
  expect(f).toMatchObject({ key: 'whole milk', per: 'g', source: 'usda' });
  expect(f.macros.cal).toBeCloseTo(0.61);
  expect(f.macros.fat).toBeCloseTo(0.033);
});
