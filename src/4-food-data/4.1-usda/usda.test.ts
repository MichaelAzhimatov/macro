// 4.1 usda — build the sqlite from tiny fixtures, then search and convert
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeAll, expect, it } from 'vitest';
import { buildUsda, nodeDb, searchUsda, toFood, type Db } from './index';

const fx = join(__dirname, 'fixtures');
let db: DatabaseSync;
let nd: Db;
let counts: { clamped: number };
beforeAll(async () => {
  const out = join(mkdtempSync(join(tmpdir(), 'usda-')), 'u.sqlite');
  counts = await buildUsda({ branded: join(fx, 'branded'), sr: join(fx, 'sr'), foundation: join(fx, 'foundation.json'),
    releases: { branded: '2026-10-29', foundation: '2026-10-29', sr: '2018-04-01' } }, out);
  db = new DatabaseSync(out);
  nd = nodeDb(db);
});

it('keeps newest per barcode, skips foods missing energy or protein, dedupes generic', async () => {
  const n = (k: string) => (db.prepare('select count(*) c from usda_foods where kind=?').get(k) as { c: number }).c;
  expect(n('branded')).toBe(5); // fdc 1 superseded by 2; fdc 4 has no energy; fdc 7 (newest of its barcode) is empty so older 6 survives
  expect(n('generic')).toBe(6); // foundation oats wins over SR oats; 901 has no energy; SR milk, cheese, two chickens, creme fraiche
  expect((db.prepare("select carb from usda_foods where fdc_id=14").get() as { carb: number }).carb).toBe(0); // negative clamped
  expect(counts.clamped).toBe(1);
  const oats = db.prepare("select * from usda_foods where name='Oats, rolled'").all() as { fdc_id: number; cal: number }[];
  expect(oats).toHaveLength(1);
  expect(oats[0]!.fdc_id).toBe(900);
  expect(oats[0]!.cal).toBe(379); // fell back to energy id 2047
});

it('searches by brand + name, falls back to 1063 sugar and nulls ml servings', async () => {
  const r = (await searchUsda(nd, 'chobani greek'));
  expect(r.map((x) => x.fdc_id)).toEqual([2]);
  expect(r[0]).toMatchObject({ brand: 'Chobani', barcode: '00012345678905', serving_g: 170, sugar: 3.2 });
  expect((await searchUsda(nd, "siggi's skyr"))[0]!).toMatchObject({ sugar: 7 });
  expect((await searchUsda(nd, 'orange'))[0]!.serving_g).toBeNull();
  expect((await searchUsda(nd, 'skyr vanilla'))[0]!.fdc_id).toBe(3);
});

it('ranks generic foods first and respects limit', async () => {
  expect((await searchUsda(nd, 'milk'))[0]!.kind).toBe('generic');
  expect((await searchUsda(nd, 'greek yogurt chobani', 1))).toHaveLength(1);
  expect(await searchUsda(nd, '"*()')).toEqual([]);
});

it('fills dataset, category, serving text and date', async () => {
  const row = (id: number) => db.prepare('select * from usda_foods where fdc_id = ?').get(id);
  expect(row(2)).toMatchObject({ dataset: 'branded', category: 'Yogurt', serving_text: '1 container (170 g)', usda_date: '2026-10-29' });
  expect(row(900)).toMatchObject({ brand: null, dataset: 'foundation', category: 'Cereal Grains and Pasta', usda_date: '2026-10-29' });
  expect(row(11)).toMatchObject({ dataset: 'sr_legacy', category: 'Dairy and Egg Products', serving_text: null, usda_date: '2018-04-01' });
});

it('keeps the older complete record when the newest one for a barcode is empty', async () => {
  expect(db.prepare('select fdc_id from usda_foods where barcode = ?').all('555')).toEqual([{ fdc_id: 6 }]);
});

it('stores missing nutrients as NULL and toFood names them', async () => {
  const r = (await searchUsda(nd, 'latte mix'))[0]!;
  expect(r).toMatchObject({ carb: null, fat: null, sugar: null, fiber: null });
  const { food, missing } = toFood(r, 'latte');
  expect(missing).toEqual(['carb', 'fat', 'sugar', 'fiber']);
  expect(food.macros).toMatchObject({ cal: 1, protein: 0.05, carb: 0, fiber: 0 });
  expect(toFood((await searchUsda(nd, 'plain rice'))[0]!, 'rice').missing).toEqual([]);
});

it('copes with NULL brands, GRM units, FTS content and odd queries', async () => {
  expect((await searchUsda(nd, 'plain rice'))[0]).toMatchObject({ brand: null, serving_g: 50 });
  expect(db.prepare('select name from usda_foods_fts where usda_foods_fts match ?').all('"rice"*')).toHaveLength(1);
  expect((await searchUsda(nd, 'Crème fraîche'))[0]?.fdc_id).toBe(15);
  expect((await searchUsda(nd, 'the creme and fraiche'))[0]?.fdc_id).toBe(15);
  expect((await searchUsda(nd, 'the a of'))).toEqual([]);
});

it('ranks the plain food above a food merely containing the words', async () => {
  expect((await searchUsda(nd, 'whole milk'))[0]?.name).toBe('Milk, whole');
  expect((await searchUsda(nd, 'chicken thigh'))[0]?.name).toBe('Chicken, thigh, boneless, skinless, raw');
});

it('converts a row to a per-gram Food', async () => {
  const { food: f } = toFood((await searchUsda(nd, 'whole milk'))[0]!, 'whole milk');
  expect(f).toMatchObject({ key: 'whole milk', per: 'g', source: 'usda' });
  expect(f.macros.cal).toBeCloseTo(0.61);
  expect(f.macros.fat).toBeCloseTo(0.033);
});
