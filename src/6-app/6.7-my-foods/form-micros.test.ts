// 6.7 my-foods — tests: vitamins, minerals and the confirmed look-alike through the form (no DOM)
import { describe, expect, it } from 'vitest';
import type { Food } from '../../0-core/0.1-data-model';
import type { UsdaRow } from '../../4-food-data/4.1-usda/4.1.2-client';
import { fromFood, fromUsda, toFood, type FormValues } from './index';

const ok = (f: FormValues, old?: Food) => {
  const r = toFood(f, old);
  if ('error' in r) throw new Error(r.error);
  return r.food;
};
const err = (f: FormValues, old?: Food) => (toFood(f, old) as { error: string }).error;

describe('6.7 vitamins, minerals and the confirmed look-alike survive editing', () => {
  const old: Food = {
    key: 'yogurt', per: 'g', source: 'usda', macros: { cal: 0.6, protein: 0.1, carb: 0.05, fat: 0.03, sugar: 0.04, fiber: 0 },
    micros: { calcium: 1.2, b12: 0.005 }, ref: { fdcId: 170903, name: 'Yogurt, Greek, plain', micros: { zinc: 0.009 } }, fdc_id: 1, note: 'n',
  };
  it('keeps micros and ref when only a macro is edited', () => {
    const f = ok({ ...fromFood(old), cal: '70' }, old);
    expect(f.micros).toEqual({ calcium: 1.2, b12: 0.005 });
    expect(f.ref).toEqual(old.ref);
    expect(f.macros.cal).toBe(0.7);
  });
  it('keeps them when saving unchanged', () => {
    expect(ok(fromFood(old), old)).toEqual(old);
  });
  it('switching per gram to per item converts micros with the grams per item, and keeps the per-gram look-alike as it is', () => {
    const f = ok({ ...fromFood(old), per: 'unit', unitG: '50' }, old);
    expect(f.micros).toEqual({ calcium: 60, b12: 0.25 });   // x 50 g
    expect(f.unit_g).toBe(50);
    expect(f.ref).toEqual(old.ref);
  });
  it('without grams per item the micros cannot be converted and are dropped; the look-alike stays', () => {
    const f = ok({ ...fromFood(old), per: 'unit' }, old);
    expect(f.micros).toBeUndefined();
    expect(f.unit_g).toBeUndefined();
    expect(f.ref).toEqual(old.ref);
  });
  it('switching per item back to per gram divides by the stored grams per item, and drops unit_g', () => {
    const egg: Food = { key: 'egg', per: 'unit', source: 'label', macros: { cal: 72, protein: 6, carb: 0, fat: 5, sugar: 0, fiber: 0 }, micros: { b12: 0.5 }, unit_g: 50 };
    const f = ok({ ...fromFood(egg), per: 'g' }, egg);
    expect(f.micros).toEqual({ b12: 0.01 });
    expect(f.unit_g).toBe(50);   // kept, so the basis can be switched back
    expect(ok(fromFood(egg), egg)).toEqual(egg);   // unchanged: identical, grams per item kept
  });
  it('rejects a bad grams-in-one-item', () => {
    expect(err({ ...fromFood(old), per: 'unit', unitG: '0' }, old)).toMatch(/Grams in one item/);
    expect(err({ ...fromFood(old), per: 'unit', unitG: 'abc' }, old)).toMatch(/Grams in one item/);
    expect(err({ ...fromFood(old), per: 'g', unitG: 'abc' }, old)).toMatch(/Grams in one item/);
  });
  it('a USDA import keeps the micros USDA reported', () => {
    const row: UsdaRow = { fdc_id: 9, name: 'Eggs', brand: null, barcode: null, dataset: 'foundation', category: null, serving_g: null, serving_text: null,
      usda_date: '2026-10-29', cal: 143, protein: 12.6, carb: 0.7, fat: 9.5, sugar: 0.4, fiber: 0, kind: 'generic', iron: 1.75, vitD: 2, vitC: null };
    const d = fromUsda(row);
    const r = toFood(d.values, undefined, d.origin);
    if ('error' in r) throw new Error(r.error);
    expect(r.food.micros).toEqual({ iron: 0.0175, vitD: 0.02 });
    // switched to per item: converted with the grams per item (a serving of 60 g here), or dropped without them
    const item = toFood({ ...d.values, per: 'unit', unitG: '60' }, undefined, d.origin);
    if ('error' in item) throw new Error(item.error);
    expect(item.food.micros).toEqual({ iron: 1.05, vitD: 1.2 });
    expect(item.food.unit_g).toBe(60);
    const bare = toFood({ ...d.values, per: 'unit', unitG: '' }, undefined, d.origin);
    if ('error' in bare) throw new Error(bare.error);
    expect(bare.food.micros).toBeUndefined();
  });
});

