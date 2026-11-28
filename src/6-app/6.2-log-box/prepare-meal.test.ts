// 6.2 log-box — tests for the decision logic (no DOM)
import { describe, expect, it } from 'vitest';
import { makeTable } from '../../1-nutrition/1.2-food-table';
import { COMPOSITES, FOODS } from '../../1-nutrition/1.2-food-table/fixtures';
import { prepareMeal } from './index';
import type { Prepared } from './index';

const table = makeTable(FOODS, COMPOSITES);
const at = new Date(2026, 0, 5, 9, 5);

describe('6.2 prepareMeal', () => {
  it('builds a meal from a clean sentence', () => {
    const r = prepareMeal('50g oats and 1 banana', table, at);
    if (!('meal' in r)) throw new Error('expected a meal');
    expect(r.meal).toMatchObject({ at: '09:05', q: 100, cal: 295, protein: 8 });
    expect(r.meal.name).toBe('50g oats and 1 banana');
  });

  it('formats the time with zero padding', () => {
    const r = prepareMeal('1 egg', table, new Date(2026, 0, 5, 0, 7));
    expect('meal' in r && r.meal.at).toBe('00:07');
  });

  it('names the meal with the full ingredient list for a composite', () => {
    const r = prepareMeal('regular lunch', table, at);
    expect('meal' in r && r.meal.name).toBe('230g chicken thigh + 200g quinoa + tomato');
  });

  it('lists the matched foods with their source', () => {
    const r = prepareMeal('50g oats and 1 banana', table, at);
    expect('meal' in r && r.sources).toEqual([
      { key: 'oats', source: 'reference' }, { key: 'banana', source: 'label' }]);
  });

  it('refuses to log when something with an amount is unmatched', () => {
    expect(prepareMeal('50g oats and 3 widgets', table, at)).toEqual({ unmatched: ['3 widgets'] });
    expect(prepareMeal('80g pita', table, at)).toEqual({ unmatched: ['80g pita'] });
    expect(prepareMeal('1 egg and wild honey and 3 widgets', table, at))
      .toEqual({ unmatched: ['3 widgets', 'wild honey'] });
  });

  it('offers a meal with the unknown words listed when none carries an amount', () => {
    const r = prepareMeal('200g greek yogurt with honey', table, at);
    if (!('meal' in r)) throw new Error('expected a meal');
    expect(r.unknown).toEqual(['honey']);
    expect(r.meal.name).toBe('200g greek yogurt with honey (not counted: honey)');
    expect(r.meal.q).toBe(100);
    expect(r.meal.protein).toBe(20);
    const clean = prepareMeal('50g oats', table, at) as Prepared;
    expect(clean.unknown).toEqual([]);
    expect(clean.meal.name).toBe('50g oats');
    const two = prepareMeal('1 egg with toast and jam', table, at) as Prepared;
    expect(two.meal.name).toBe('1 egg with toast and jam (not counted: toast, jam)');
  });

  it('blocks when a known food has no amount, and still lets pure unknowns through', () => {
    expect(prepareMeal('some quinoa and 1 egg', table, at)).toEqual({ unmatched: ['quinoa'] });
    expect(prepareMeal('egg yolks', table, at)).toEqual({ unmatched: ['egg yolks'] });
    expect(prepareMeal('had oats for breakfast', table, at)).toEqual({ unmatched: ['oats'] });
    expect('meal' in prepareMeal('1 egg with honey', table, at)).toBe(true);
  });

  it('keeps one source entry per matched food, with its real key', () => {
    const r = prepareMeal('1 egg and 1 egg', table, at);
    expect('meal' in r && r.sources.map(s => s.key)).toEqual(['egg', 'egg']);
  });

  it('refuses to log when nothing is recognised, or the text is empty', () => {
    expect(prepareMeal('hello there', table, at)).toEqual({ unmatched: ['hello there'] });
    expect(prepareMeal('   ', table, at)).toEqual({ unmatched: [] });
  });
});
