// 1.1 parser — edge cases that used to misprice silently
import { describe, expect, it } from 'vitest';
import { makeTable } from '../1.2-food-table';
import { COMPOSITES, FOODS } from '../1.2-food-table/fixtures';
import type { Food } from '../../0-core/0.1-data-model';
import { price as priced } from './index';

/** price() with unmatched flattened to its text, to keep expectations short. */
const price = (text: string, t: Parameters<typeof priced>[1]) => {
  const r = priced(text, t);
  return { ...r, unmatched: r.unmatched.map(u => u.text) };
};


const table = makeTable(FOODS, COMPOSITES);

describe('1.1 parser edge cases', () => {
  it('a long key with a plural is not beaten by a shorter key', () => {
    const r = price('230g chicken thighs', table);
    expect(r.used).toEqual([{ key: 'chicken thigh', text: '230g chicken thigh', amount: 230 }]);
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

  it('lets cooking, serving and meal words follow a food', () => {
    expect(price('2 eggs scrambled', table)).toMatchObject({ macros: { cal: 144 }, unmatched: [] });
    expect(price('100g rice cooked', table)).toMatchObject({ macros: { cal: 130 }, unmatched: [] });
    expect(price('had 50g oats for breakfast', table)).toMatchObject({ macros: { cal: 190 }, unmatched: [] });
  });

  it('prices a food after "on" when it is in the table, else reports it', () => {
    expect(price('2 eggs on toast', table)).toMatchObject({ macros: { cal: 144 }, unmatched: ['toast'] });
    const toast: Food = { key: 'toast', per: 'unit', macros: { cal: 80, protein: 3, carb: 14, fat: 1, sugar: 1, fiber: 1 }, source: 'label' };
    const withToast = makeTable([...FOODS, toast], COMPOSITES);
    expect(price('2 eggs on toast', withToast)).toMatchObject({ macros: { cal: 224 }, unmatched: [] });
    expect(price('200ml milk in coffee', table)).toMatchObject({ macros: { cal: 100 }, unmatched: ['coffee'] });
  });

  it('reports any unknown word, with or without a quantity', () => {
    expect(price('200g greek yogurt with honey', table)).toMatchObject({ macros: { protein: 20 }, unmatched: ['honey'] });
    expect(price('ate some pizza', table).unmatched).toEqual(['pizza']);
    expect(price('1 egg and wild honey', table).unmatched).toEqual(['wild honey']);
    expect(price('had oats for breakfast', table).unmatched).toEqual(['oats']);
  });

  it('matches y to ies plurals', () => {
    const f = (key: string, per: 'g' | 'unit', cal: number): Food =>
      ({ key, per, macros: { cal, protein: 0, carb: 0, fat: 0, sugar: 0, fiber: 0 }, source: 'label' });
    const t = makeTable([f('blueberry', 'g', 0.6), f('raspberry', 'unit', 2), f('tray', 'unit', 9)], []);
    expect(price('200g blueberries', t)).toMatchObject({ macros: { cal: 120 }, unmatched: [] });
    expect(price('200g blueberry', t).macros.cal).toBe(120);
    expect(price('30 raspberries', t)).toMatchObject({ macros: { cal: 60 }, unmatched: [] });
    expect(price('2 trays', t).macros.cal).toBe(18);
    expect(price('200g blueberries', t).used).toEqual([{ key: 'blueberry', text: '200g blueberries', amount: 200 }]);
  });

  it('prices an alias as its food and reports the real key', () => {
    const yogurt = { ...table.foods.get('greek yogurt')!, aliases: ['greek', 'chobani'] };
    const t = makeTable([...FOODS.filter(f => f.key !== 'greek yogurt'), yogurt], COMPOSITES);
    for (const name of ['greek yogurt', 'greek', 'chobani']) {
      const r = price(`200g ${name}`, t);
      expect(r.macros.protein).toBe(20);
      expect(r.used.map(u => u.key)).toEqual(['greek yogurt']);
    }
  });

  it('tells quantity, no-amount and unknown misses apart', () => {
    const kinds = (text: string) => priced(text, table).unmatched.map(u => `${u.kind}:${u.text}`);
    expect(kinds('3 widgets')).toEqual(['quantity:3 widgets']);
    expect(kinds('80g pita')).toEqual(['quantity:80g pita']);
    expect(kinds('3 oats')).toEqual(['quantity:3 oats']);
    expect(kinds('some quinoa')).toEqual(['no-amount:quinoa']);
    expect(kinds('egg yolks')).toEqual(['no-amount:egg yolks']);
    expect(kinds('1 egg with honey')).toEqual(['unknown:honey']);
    expect(kinds('2 regular lunch')).toEqual(['quantity:2']);
  });

  it('treats number words as quantities, so the meal is blocked', () => {
    const kinds = (text: string) => priced(text, table).unmatched.map(u => `${u.kind}:${u.text}`);
    expect(kinds('three eggs')).toEqual(['quantity:three']);
    expect(kinds('a dozen eggs')).toEqual(['quantity:dozen']);
    expect(kinds('two bananas and 50g oats')).toEqual(['quantity:two']);
    expect(kinds('no eggs today')).toEqual(['quantity:no']);
    expect(kinds('a few sardines')).toEqual(['quantity:few']);
    expect(kinds('a couple of eggs')).toEqual(['quantity:couple']);
    expect(kinds('double egg')).toEqual(['quantity:double']);
    expect(kinds('half-dozen eggs')).toEqual(['quantity:half', 'quantity:dozen']);
    expect(kinds('1 egg with honey')).toEqual(['unknown:honey']);
  });
});
