// 1.1 parser — one test per rule
import { describe, expect, it } from 'vitest';
import { makeTable } from '../1.2-food-table';
import { COMPOSITES, FOODS } from '../1.2-food-table/fixtures';
import { price as priced } from './index';

/** price() with unmatched flattened to its text, to keep expectations short. */
const price = (text: string, t: Parameters<typeof priced>[1]) => {
  const r = priced(text, t);
  return { ...r, unmatched: r.unmatched.map(u => u.text) };
};


const table = makeTable(FOODS, COMPOSITES);
const f = (k: string) => table.foods.get(k)!.macros;

describe('1.1 parser: Used carries the amount', () => {
  it('grams for per-gram foods, items for per-unit foods, bare grams when no amount is given', () => {
    expect(priced('230g chicken thigh and 2 eggs and a tomato', table).used.map((u) => [u.key, u.amount])).toEqual([['chicken thigh', 230], ['tomato', 120], ['egg', 2]]);
  });
});

describe('1.1 parser', () => {
  it('1. expands composites in the pricing and in the label', () => {
    const r = price('Regular Lunch', table);
    expect(r.label).toBe('230g chicken thigh + 200g quinoa + tomato');
    expect(r.macros.cal).toBe(Math.round(230 * f('chicken thigh').cal + 200 * f('quinoa').cal + 120 * f('tomato').cal));
    expect(r.unmatched).toEqual([]);
    expect(price('had regular lunch and an apple', table).label).toBe(
      'had 230g chicken thigh + 200g quinoa + tomato and an apple');
  });

  it('2. longest key wins and matched text is consumed', () => {
    const r = price('230g chicken thigh', table);
    expect(r.used).toEqual([{ key: 'chicken thigh', text: '230g chicken thigh', amount: 230 }]);
    expect(r.macros.protein).toBe(Math.round(230 * 0.2));
    expect(price('100g chicken', table).macros.protein).toBe(30);
  });

  it('3. per-gram foods need g or ml; a plain number is never grams', () => {
    expect(price('200ml of milk', table).macros.cal).toBe(100);
    expect(price('50g cooked oats', table).macros.cal).toBe(190);
    expect(price('3 oats', table).macros.cal).toBe(0);
    expect(price('3 oats', table).unmatched).toContain('3 oats');
  });

  it('4. per-unit foods count, never read grams as units', () => {
    expect(price('80g pita', table).macros.cal).toBe(0);
    expect(price('80g pita', table).unmatched).toEqual(['80g pita']);
    expect(price('2 pita', table).macros.cal).toBe(330);
    expect(price('half a pita', table).macros.cal).toBe(83);
    expect(price('half pita', table).macros.cal).toBe(83);
    expect(price('a banana', table).macros.cal).toBe(105);
    expect(price('2 large eggs', table).macros.cal).toBe(144);
    expect(price('3 eggs and 1 banana', table).macros.cal).toBe(216 + 105);
  });

  it('4b. per-unit keys match simple plurals', () => {
    expect(price('4 eggs', table).macros.cal).toBe(288);
    expect(price('2 bananas', table).macros.cal).toBe(210);
    expect(price('3 sardines', table).macros.cal).toBe(75);
    expect(price('2 eggs and bananas', table).used).toHaveLength(2);
  });

  it('5. a bare per-gram food uses its bare grams, else is unmatched', () => {
    expect(price('tomato', table).macros.cal).toBe(24);
    const r = price('some quinoa', table);
    expect(r.macros.cal).toBe(0);
    expect(r.unmatched).toContain('quinoa');
  });

  it('6. leftover text with a quantity is reported, not swallowed', () => {
    const r = price('200g greek yogurt and 3 widgets', table);
    expect(r.macros.protein).toBe(20);
    expect(r.unmatched).toEqual(['3 widgets']);
    expect(price('150g mystery stew', table).unmatched).toEqual(['150g mystery stew']);
  });

  it('7. rounds (fiber to 1 decimal) and ignores case', () => {
    const r = price('1 BANANA + 50G Oats', table);
    expect(r.macros).toEqual({ cal: 295, protein: 8, carb: 60, fat: 4, sugar: 15, fiber: 8.1 });
    expect(r.used).toHaveLength(2);
  });
});
