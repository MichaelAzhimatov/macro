// 6.2 log-box — tests for the decision logic (no DOM)
import { describe, expect, it } from 'vitest';
import { makeTable } from '../../1-nutrition/1.2-food-table';
import { COMPOSITES, FOODS } from '../../1-nutrition/1.2-food-table/fixtures';
import { prepareMeal } from './index';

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

  it('refuses to log when anything is unmatched', () => {
    expect(prepareMeal('50g oats and 3 widgets', table, at)).toEqual({ unmatched: ['3 widgets'] });
  });

  it('refuses to log when nothing is recognised, or the text is empty', () => {
    expect(prepareMeal('hello there', table, at)).toEqual({ unmatched: ['hello there'] });
    expect(prepareMeal('   ', table, at)).toEqual({ unmatched: [] });
  });
});
