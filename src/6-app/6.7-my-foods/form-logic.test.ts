// 6.7 my-foods — tests for the pure form logic (no DOM)
import { describe, expect, it } from 'vitest';
import type { Food } from '../../0-core/0.1-data-model';
import type { UsdaRow } from '../../4-food-data/4.1-usda/4.1.2-client';
import { blankForm, filterFoods, fromFood, fromUsda, listLine, usdaLine, sourceOptions, toFood, type FormValues } from './index';

const form = (o: Partial<FormValues> = {}): FormValues =>
  ({ ...blankForm(), key: 'Honey', cal: '304', protein: '0.3', carb: '82', sugar: '82', ...o });
const ok = (f: FormValues, old?: Food) => {
  const r = toFood(f, old);
  if ('error' in r) throw new Error(r.error);
  return r.food;
};
const err = (f: FormValues, old?: Food) => (toFood(f, old) as { error: string }).error;

describe('6.7 toFood', () => {
  it('turns label numbers per 100 g into per gram', () => {
    const f = ok(form());
    expect(f).toMatchObject({ key: 'honey', per: 'g', source: 'label' });
    expect(f.macros).toEqual({ cal: 3.04, protein: 0.003, carb: 0.82, fat: 0, sugar: 0.82, fiber: 0 });
  });

  it('keeps per-item numbers as typed and ignores bare grams', () => {
    const f = ok(form({ key: 'egg', per: 'unit', cal: '72', bare: '50' }));
    expect(f.macros.cal).toBe(72);
    expect(f.bare).toBeUndefined();
  });

  it('cleans the key, splits aliases and reads bare grams', () => {
    const f = ok(form({ aliases: ' Hny, , manuka ', bare: '20' }));
    expect(f.aliases).toEqual(['hny', 'manuka']);
    expect(f.bare).toBe(20);
    expect(ok(form({ aliases: '' })).aliases).toBeUndefined();
  });

  it('treats a blank number as 0 and rejects bad input with a message', () => {
    expect(ok(form({ fat: '' })).macros.fat).toBe(0);
    expect(err(form({ key: '  ' }))).toMatch(/name/i);
    expect(err(form({ cal: 'lots' }))).toMatch(/cal.*number/i);
    expect(err(form({ protein: '-1' }))).toMatch(/negative protein \(-1\)/);
    expect(err(form({ bare: '0' }))).toMatch(/bare/i);
    expect(err(form({ bare: 'x' }))).toMatch(/bare/i);
    expect(err(form({ aliases: 'a, A' }))).toMatch(/duplicate key "a"/);
  });

  it('allows usda as a source only when editing a usda food', () => {
    expect(err(form({ source: 'usda' }))).toMatch(/usda/);
    const old: Food = { ...ok(form()), source: 'usda', note: 'n' };
    expect(ok(form({ source: 'usda' }), old)).toMatchObject({ source: 'usda', note: 'n' });
    expect(sourceOptions()).toEqual(['label', 'measured', 'reference']);
    expect(sourceOptions(old)).toEqual(['label', 'measured', 'reference', 'usda']);
  });
});

describe('6.7 fromFood, listLine, filterFoods', () => {
  const oats: Food = { key: 'oats', per: 'g', macros: { cal: 3.8, protein: 0.57, carb: 0.66, fat: 0.07, sugar: 0.01, fiber: 0.1 }, source: 'reference', aliases: ['porridge'], bare: 40 };
  const egg: Food = { key: 'egg', per: 'unit', macros: { cal: 72, protein: 6.3, carb: 0.4, fat: 4.8, sugar: 0.2, fiber: 0 }, source: 'label' };

  it('shows per-gram foods per 100 g without float noise, and round-trips', () => {
    const v = fromFood(oats);
    expect(v).toMatchObject({ cal: '380', protein: '57', carb: '66', aliases: 'porridge', bare: '40' });
    expect(ok(v)).toEqual(oats);
    expect(ok(fromFood(egg))).toEqual(egg);
  });

  it('describes a food in one line', () => {
    expect(listLine(oats)).toBe('380 cal · 57 g protein · per 100 g');
    expect(listLine(egg)).toBe('72 cal · 6.3 g protein · per item');
  });

  it('starts a new form with a prefilled key', () => {
    expect(blankForm('honey')).toMatchObject({ key: 'honey', per: 'g', source: 'label', cal: '' });
  });

  it('filters by key or alias, ignoring case', () => {
    expect(filterFoods([oats, egg], 'PORR')).toEqual([oats]);
    expect(filterFoods([oats, egg], 'eg')).toEqual([egg]);
    expect(filterFoods([oats, egg], '  ')).toEqual([oats, egg]);
  });
});

describe('6.7 precision and strictness', () => {
  it('stores per-gram values to 6 significant digits', () => {
    expect(ok(form({ cal: '100', protein: '17.3' })).macros).toMatchObject({ cal: 1, protein: 0.173 });
    expect(ok(form({ cal: '333.333333' })).macros.cal).toBe(3.33333);
    expect(ok(form({ per: 'unit', cal: '72.123456789' })).macros.cal).toBe(72.1235);
  });

  it('saves an unedited food back exactly, converting only the fields the user changed', () => {
    const old: Food = { key: 'oats', per: 'g', macros: { cal: 3.8412345, protein: 0.1234567, carb: 0.66, fat: 0.07, sugar: 0.01, fiber: 0.1 }, source: 'usda', note: 'n' };
    expect(ok(fromFood(old), old)).toEqual(old);
    const edited = ok({ ...fromFood(old), protein: '20' }, old);
    expect(edited.macros).toEqual({ ...old.macros, protein: 0.2 });
    const flipped = ok({ ...fromFood(old), per: 'unit' }, old);
    expect(flipped.macros.cal).toBe(384.123);   // a basis change converts everything
  });

  it('collapses inner whitespace in the name and aliases', () => {
    const f = ok(form({ key: '  Greek   Yogurt ', aliases: ' Plain  Greek ,  hny ' }));
    expect(f.key).toBe('greek yogurt');
    expect(f.aliases).toEqual(['plain greek', 'hny']);
  });

  it('rejects hex, exponent, signs and commas in number fields', () => {
    for (const bad of ['0x10', '1e3', '1e400', '+5', '1,5', 'Infinity', '--1']) {
      expect(err(form({ cal: bad }))).toMatch(/cal is not a number/);
    }
    expect(err(form({ bare: '0x10' }))).toMatch(/bare/i);
    expect(err(form({ bare: '1e2' }))).toMatch(/bare/i);
    expect(ok(form({ cal: ' 12.5 ', fat: '.5' })).macros.fat).toBe(0.005);
  });
});

describe('6.7 fromUsda', () => {
  const row: UsdaRow = { fdc_id: 2756285, name: 'Chobani  Yogurt, Greek, BLENDED', brand: 'Chobani', barcode: '00818290019592', dataset: 'branded',
    category: 'Yogurt', serving_g: 150, serving_text: '1 CONTAINER', usda_date: '2026-04-23', cal: 93.3333, protein: 7.3333, carb: 12, fat: 1.6667, sugar: null, fiber: null, kind: 'branded' };

  it('prefills a per 100 g form from the USDA numbers, with the name as the key', () => {
    const d = fromUsda(row);
    expect(d.values).toMatchObject({ key: 'chobani yogurt, greek, blended', per: 'g', source: 'usda', cal: '93.3333', protein: '7.3333', carb: '12', fat: '1.6667', aliases: '' });
    expect(d.origin).toEqual({ fdc_id: 2756285, barcode: '00818290019592', missing: ['sugar', 'fiber'] });
  });
  it('leaves what USDA did not report blank and names it', () => {
    const d = fromUsda(row);
    expect([d.values.sugar, d.values.fiber]).toEqual(['', '']);
    expect(d.missing).toEqual(['sugar', 'fiber']);
  });
  it('drops a barcode that is not 6 to 14 digits rather than failing the save', () => {
    expect(fromUsda({ ...row, barcode: 'n/a' }).origin).not.toHaveProperty('barcode');
    expect(fromUsda({ ...row, barcode: null }).origin).not.toHaveProperty('barcode');
  });
  it('saves as a usda food per gram, keeping fdc_id and barcode, and notes the blanks it counted as 0', () => {
    const d = fromUsda(row);
    const r = toFood(d.values, undefined, d.origin);
    if ('error' in r) throw new Error(r.error);
    expect(r.food).toMatchObject({ key: 'chobani yogurt, greek, blended', per: 'g', source: 'usda', fdc_id: 2756285, barcode: '00818290019592' });
    expect(r.food.macros.cal).toBeCloseTo(0.933333);
    expect(r.food.macros).toMatchObject({ sugar: 0, fiber: 0 });
    expect(r.food.note).toBe('USDA did not report sugar, fiber (counted as 0)');
  });
  it('writes no note for blanks the user filled in from the label', () => {
    const d = fromUsda(row);
    const r = toFood({ ...d.values, sugar: '9', fiber: '0.5' }, undefined, d.origin);
    if ('error' in r) throw new Error(r.error);
    expect(r.food.note).toBeUndefined();
    expect(r.food.macros).toMatchObject({ sugar: 0.09, fiber: 0.005 });
  });
  it('still refuses source usda for a hand-typed food, and keeps ids when editing an imported one', () => {
    expect(err(form({ source: 'usda' }))).toMatch(/only by the USDA import/);
    const old: Food = { key: 'skyr', per: 'g', macros: { cal: 0.6, protein: 0.1, carb: 0.04, fat: 0, sugar: 0.04, fiber: 0 }, source: 'usda', fdc_id: 77, barcode: '00818290019592' };
    expect(ok({ ...fromFood(old), protein: '11' }, old)).toMatchObject({ fdc_id: 77, barcode: '00818290019592', source: 'usda' });
  });
});

describe('6.7 usdaLine', () => {
  const base = { fdc_id: 1, name: 'x', brand: null, barcode: null, dataset: 'sr_legacy', category: null, serving_g: null, serving_text: null, usda_date: '2018-04-01', cal: 93.3333, protein: 7.3333, carb: 1, fat: 1, sugar: 1, fiber: 1, kind: 'generic' as const };
  it('shows calories and protein per 100 g, plus the serving when there is one', () => {
    expect(usdaLine(base)).toBe('93 cal · 7.3 g protein · per 100 g');
    expect(usdaLine({ ...base, serving_text: '1 CONTAINER', serving_g: 150 })).toBe('93 cal · 7.3 g protein · per 100 g · serving 1 CONTAINER');
    expect(usdaLine({ ...base, serving_g: 150 })).toBe('93 cal · 7.3 g protein · per 100 g · serving 150 g');
  });
});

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
    expect(f.unit_g).toBeUndefined();
    expect(ok(fromFood(egg), egg)).toEqual(egg);   // unchanged: identical, grams per item kept
  });
  it('rejects a bad grams-per-item, only checked for per-item foods', () => {
    expect(err({ ...fromFood(old), per: 'unit', unitG: '0' }, old)).toMatch(/Grams per item/);
    expect(err({ ...fromFood(old), per: 'unit', unitG: 'abc' }, old)).toMatch(/Grams per item/);
    expect(ok({ ...fromFood(old), per: 'g', unitG: 'abc' }, old).unit_g).toBeUndefined();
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

