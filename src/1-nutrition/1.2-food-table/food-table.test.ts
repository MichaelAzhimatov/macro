// 1.2 food-table — tests
import { describe, expect, it } from 'vitest';
import { COMPOSITES, FOODS } from './fixtures';
import { makeTable, validateFoods } from './index';

describe('1.2 food table', () => {
  const t = makeTable(FOODS, COMPOSITES);

  it('looks foods and composites up by key', () => {
    expect(t.foods.get('oats')?.per).toBe('g');
    expect(t.composites.get('regular lunch')).toContain('chicken thigh');
  });

  it('sorts keys longest first, separately per gram and per unit', () => {
    expect(t.gramKeys.indexOf('chicken thigh')).toBeLessThan(t.gramKeys.indexOf('chicken'));
    expect(t.gramKeys).not.toContain('egg');
    expect(t.unitKeys).toContain('egg');
    expect(t.unitKeys).not.toContain('oats');
    const lens = t.gramKeys.map(k => k.length);
    expect(lens).toEqual([...lens].sort((a, b) => b - a));
  });

  it('rejects duplicate keys, including food vs composite', () => {
    expect(() => makeTable([FOODS[0]!, FOODS[0]!], [])).toThrow(/duplicate key "chicken thigh"/);
    expect(() => makeTable([FOODS[0]!], [{ key: 'Chicken Thigh', expands: 'x' }])).toThrow(/duplicate/);
  });

  it('rejects negative macros naming the food', () => {
    const bad = { ...FOODS[0]!, macros: { ...FOODS[0]!.macros, fat: -1 } };
    expect(() => makeTable([bad], [])).toThrow(/"chicken thigh" has negative fat/);
  });

  it('registers aliases as extra keys for the same food', () => {
    const yogurt = { ...FOODS.find(f => f.key === 'greek yogurt')!, aliases: ['Greek', 'chobani'] };
    const al = makeTable([yogurt, ...FOODS.filter(f => f.key !== 'greek yogurt')], COMPOSITES);
    expect(al.foods.get('greek')).toBe(yogurt);
    expect(al.foods.get('chobani')).toBe(yogurt);
    expect(al.gramKeys).toContain('chobani');
    const lens = al.gramKeys.map(k => k.length);
    expect(lens).toEqual([...lens].sort((a, b) => b - a));
  });

  it('rejects an alias that duplicates any key or alias', () => {
    const f0 = FOODS[0]!;
    expect(() => makeTable([{ ...f0, aliases: ['oats'] }, FOODS.find(f => f.key === 'oats')!], [])).toThrow(/duplicate key "oats"/);
    expect(() => makeTable([{ ...f0, aliases: ['x', 'X'] }], [])).toThrow(/duplicate key "x"/);
    expect(() => makeTable([{ ...f0, aliases: ['regular lunch'] }], COMPOSITES)).toThrow(/duplicate/);
  });

  it('rejects NaN and infinite macros', () => {
    const nan = { ...FOODS[0]!, macros: { ...FOODS[0]!.macros, cal: NaN } };
    expect(() => makeTable([nan], [])).toThrow(/"chicken thigh" has invalid cal/);
    const inf = { ...FOODS[0]!, macros: { ...FOODS[0]!.macros, carb: Infinity } };
    expect(() => makeTable([inf], [])).toThrow(/invalid carb/);
  });

  it('rejects a bare weight that is not a positive finite number', () => {
    for (const bare of [0, -5, NaN, Infinity]) {
      expect(() => makeTable([{ ...FOODS[0]!, bare }], [])).toThrow(/"chicken thigh" has invalid bare/);
    }
    expect(() => makeTable([{ ...FOODS[0]!, bare: 50 }], [])).not.toThrow();
  });

  it('validates aliases: an array of non-empty strings, trimmed and lower-cased', () => {
    const f0 = FOODS.find(f => f.key === 'oats')!;
    for (const aliases of ['porridge', [''], ['  '], [5], [null]]) {
      expect(() => makeTable([{ ...f0, aliases } as never], [])).toThrow(/"oats" aliases/);
    }
    const t = makeTable([{ ...f0, aliases: ['  Porridge '] }], []);
    expect(t.foods.get('porridge')).toBeDefined();
    expect(() => makeTable([{ ...f0, aliases: [' Mush', 'mush '] }], [])).toThrow(/duplicate key "mush"/);
  });

  it('caps key, alias and note length so one food cannot be huge', () => {
    const base = FOODS[0]!;
    const long = (n: number) => 'x'.repeat(n);
    expect(validateFoods([{ ...base, key: long(81) }], []).errors[0]).toMatch(/key is longer than 80/);
    expect(validateFoods([{ ...base, key: long(80) }], []).errors).toEqual([]);
    expect(validateFoods([{ ...base, aliases: [long(81)] }], []).errors[0]).toMatch(/alias is longer than 80/);
    expect(validateFoods([{ ...base, aliases: Array.from({ length: 21 }, (_, i) => `a${i}`) }], []).errors[0]).toMatch(/more than 20 aliases/);
    expect(validateFoods([{ ...base, note: long(501) }], []).errors[0]).toMatch(/note is longer than 500/);
    expect(validateFoods([{ ...base, note: 7 as unknown as string }], []).errors[0]).toMatch(/note must be text/);
    expect(validateFoods([{ ...base, note: long(500) }], []).errors).toEqual([]);
  });

  it('accepts an FDC id and a barcode, rejects nonsense ones', () => {
    const base = FOODS[0]!;
    expect(validateFoods([{ ...base, fdc_id: 2756285, barcode: '00818290019592' }], []).errors).toEqual([]);
    for (const bad of [{ fdc_id: 0 }, { fdc_id: 1.5 }, { fdc_id: '7' as unknown as number }, { barcode: '12345' }, { barcode: '1234567890123456' }, { barcode: 'abc12345' }])
      expect(validateFoods([{ ...base, ...bad }], []).errors[0], JSON.stringify(bad)).toMatch(/fdc_id|barcode/);
  });

  it('validateFoods drops bad and duplicate entries instead of throwing', () => {
    const [chicken, oats, milk] = [FOODS[0]!, FOODS[3]!, FOODS[4]!];
    const r = validateFoods(
      [chicken, { ...oats, macros: { ...oats.macros, cal: -1 } }, chicken, { ...milk, aliases: [''] } as never, milk],
      [{ key: 'chicken thigh', expands: 'x' }, { key: 'brunch', expands: '1 egg' }],
    );
    expect(r.foods).toEqual([chicken, milk]);
    expect(r.composites).toEqual([{ key: 'brunch', expands: '1 egg' }]);
    expect(r.errors).toHaveLength(4);
    expect(r.errors.join(' ')).toMatch(/oats.*negative cal/);
    expect(() => makeTable(r.foods, r.composites)).not.toThrow();
  });
});

describe('1.2 micros (vitamins and minerals)', () => {
  const base = { key: 'x', per: 'g', source: 'label', macros: { cal: 1, protein: 0, carb: 0, fat: 0, sugar: 0, fiber: 0 } } as const;
  const check = (micros: unknown) => validateFoods([{ ...base, micros } as never], []);

  it('accepts optional micros, and none at all', () => {
    expect(check({ vitD: 0.2, iron: 0, omega3: 0.01 }).errors).toEqual([]);
    expect(check({}).errors).toEqual([]);
    expect(check(undefined).errors).toEqual([]);
    expect(check({ vitD: 0.2 }).foods[0]!.micros).toEqual({ vitD: 0.2 });
  });
  it('refuses negative, non-finite, unknown-key or non-object micros, with a reason', () => {
    expect(check({ iron: -1 }).errors[0]).toMatch(/invalid iron/);
    expect(check({ iron: NaN }).errors[0]).toMatch(/invalid iron/);
    expect(check({ iron: null }).errors[0]).toMatch(/invalid iron/);   // unknown is a missing key, never null or 0
    expect(check({ biotin: 5 }).errors[0]).toMatch(/unknown nutrient \(biotin\)/);
    expect(check([1]).errors[0]).toMatch(/micros must be an object/);
    expect(check('x').errors[0]).toMatch(/micros must be an object/);
  });
});

describe('1.2 ref (the confirmed USDA look-alike)', () => {
  const base = { key: 'x', per: 'g', source: 'label', macros: { cal: 1, protein: 0, carb: 0, fat: 0, sugar: 0, fiber: 0 } } as const;
  const check = (ref: unknown) => validateFoods([{ ...base, ref } as never], []);
  it('accepts a ref with an fdc id, a name and valid micros', () => {
    expect(check({ fdcId: 2345678, name: 'Yogurt, Greek, plain', micros: { calcium: 1.1 } }).errors).toEqual([]);
    expect(check(undefined).errors).toEqual([]);
  });
  it('refuses a malformed ref, with a reason', () => {
    expect(check({ name: 'Yogurt', micros: {} }).errors[0]).toMatch(/ref needs an fdcId and a name/);
    expect(check({ fdcId: 0, name: 'Yogurt', micros: {} }).errors[0]).toMatch(/ref needs an fdcId/);
    expect(check({ fdcId: 1, name: '', micros: {} }).errors[0]).toMatch(/ref needs an fdcId/);
    expect(check({ fdcId: 1, name: 'Y', micros: { iron: -1 } }).errors[0]).toMatch(/ref has invalid iron/);
    expect(check({ fdcId: 1, name: 'Y' }).errors[0]).toMatch(/ref micros must be an object/);
    expect(check('x').errors[0]).toMatch(/ref needs an fdcId/);
  });
});

describe('1.2 unit_g (grams in one item)', () => {
  const base = { key: 'egg', per: 'unit', source: 'label', macros: { cal: 72, protein: 6, carb: 0, fat: 5, sugar: 0, fiber: 0 } } as const;
  it('accepts a positive number and refuses anything else', () => {
    expect(validateFoods([{ ...base, unit_g: 50 } as never], []).errors).toEqual([]);
    for (const bad of [0, -1, NaN, '50', null]) expect(validateFoods([{ ...base, unit_g: bad } as never], []).errors[0]).toMatch(/invalid unit_g/);
  });
});

