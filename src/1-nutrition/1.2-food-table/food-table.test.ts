// 1.2 food-table — tests
import { describe, expect, it } from 'vitest';
import { COMPOSITES, FOODS, makeTable } from './index';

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
});
