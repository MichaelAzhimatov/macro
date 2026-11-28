// 1.1 parser — edge cases that used to misprice silently
import { describe, expect, it } from 'vitest';
import { makeTable } from '../1.2-food-table';
import { COMPOSITES, FOODS } from '../1.2-food-table/fixtures';
import { price } from './index';

const table = makeTable(FOODS, COMPOSITES);

describe('1.1 parser edge cases', () => {
  it('a long key with a plural is not beaten by a shorter key', () => {
    const r = price('230g chicken thighs', table);
    expect(r.used).toEqual([{ key: 'chicken thigh', text: '230g chicken thigh' }]);
    expect(r.macros.protein).toBe(46);
    expect(r.unmatched).toEqual([]);
  });

  it('filler between a count and a food never crosses and/with/plus', () => {
    const r = price('2 toast and egg', table);
    expect(r.macros.cal).toBe(72);
    expect(r.unmatched).toEqual(['2 toast']);
    expect(price('2 toast with egg', table).macros.cal).toBe(72);
    expect(price('2 large eggs', table).macros.cal).toBe(144);
  });

  it('reads fractions', () => {
    expect(price('1/2 pita', table).macros.cal).toBe(83);
    expect(price('½ pita', table).macros.cal).toBe(83);
    expect(price('half an egg', table).macros.cal).toBe(36);
    expect(price('1/0 pita', table).unmatched).toEqual(['1/0 pita']);
  });

  it('reports a number that nothing used', () => {
    expect(price('2 regular lunch', table).unmatched).toEqual(['2']);
    const r = price('200g oats 2', table);
    expect(r.macros.cal).toBe(760);
    expect(r.unmatched).toEqual(['2']);
    expect(price('oats 1/2', table).unmatched).toEqual(['oats', '1/2']);
  });

  it('reports a food followed by an unknown word instead of pricing it', () => {
    const r = price('2 egg yolks', table);
    expect(r.macros.cal).toBe(0);
    expect(r.unmatched).toEqual(['2 egg yolks']);
    expect(price('egg yolks', table).unmatched).toEqual(['egg yolks']);
    expect(price('200g chicken breast', table).unmatched).toEqual(['200g chicken breast']);
  });

  it('lets stop words and other foods follow a food', () => {
    expect(price('2 eggs for breakfast', table).macros.cal).toBe(144);
    expect(price('had an apple', table).macros.cal).toBe(95);
    expect(price('1 banana 1 egg', table).macros.cal).toBe(177);
    expect(price('1 egg, 1 banana', table).unmatched).toEqual([]);
  });

  it('inserts composite expansions literally ($& is not special)', () => {
    const t = makeTable(FOODS, [{ key: 'odd meal', expands: '1 egg $& 1 banana' }]);
    expect(price('odd meal', t).label).toBe('1 egg $& 1 banana');
  });

  it('returns unrounded exact macros', () => {
    const r = price('1/3 pita', table);
    expect(r.exact.cal).toBeCloseTo(55, 6);
    expect(r.macros.cal).toBe(55);
    expect(price('50g oats', table).exact.fiber).toBeCloseTo(5, 6);
  });
});
