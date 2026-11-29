// 6.2 log-box — tests: the frequent-meals chips
import { describe, expect, it } from 'vitest';
import { emptyDay, type Day } from '../../0-core/0.1-data-model';
import { makeTable } from '../../1-nutrition/1.2-food-table';
import { COMPOSITES, FOODS } from '../../1-nutrition/1.2-food-table/fixtures';
import { frequentMeals, plainName, prepareMeal } from './index';

const meal = (name: string, at: string | null = '12:00') => ({ name, at, cal: 100, protein: 1, carb: 1, fat: 1, sugar: 0, fiber: 0, q: 100 });
const day = (date: string, ...names: string[]): Day => ({ ...emptyDay(date), meals: names.map((n) => meal(n)) });
const today = '2026-01-31';

describe('6.2 frequentMeals', () => {
  it('ranks by how often a meal was logged, merging case and spacing', () => {
    const days = [day('2026-01-10', '50g oats', '1 egg'), day('2026-01-12', '50G OATS ', '1 egg', '1 banana'), day('2026-01-20', '50g oats')];
    expect(frequentMeals(days, today)).toEqual(['50g oats', '1 egg', '1 banana']);
  });
  it('treats extra spaces inside a meal as one space', () => {
    expect(frequentMeals([day('2026-01-10', '50g   oats  and 1 banana'), day('2026-01-11', '50g oats and 1 banana')], today)).toEqual(['50g oats and 1 banana']);
  });
  it('shows the most recent spelling, and breaks ties by recency then name', () => {
    const days = [day('2026-01-10', '1 Egg'), day('2026-01-11', '1 egg'), day('2026-01-12', '1 banana'), day('2026-01-13', '1 apple'), day('2026-01-13', '1 apple')];
    expect(frequentMeals(days, today)).toEqual(['1 apple', '1 egg', '1 banana']);
  });
  it('looks at the last 30 days only, and gives at most 6', () => {
    expect(frequentMeals([day('2025-12-31', 'old meal'), day('2026-01-01', 'edge meal'), day('2026-01-05', 'new meal')], today)).toEqual(['new meal']);   // 30 days before the 31st: the 1st is out
    const many = Array.from({ length: 9 }, (_, i) => day(`2026-01-${String(10 + i).padStart(2, '0')}`, `food ${i}`));
    expect(frequentMeals(many, today)).toHaveLength(6);
    expect(frequentMeals([], today)).toEqual([]);
  });
  it('drops the "(not counted: …)" note, and the text prices again through the log box', () => {
    expect(plainName('1 egg and zzz (not counted: zzz)')).toBe('1 egg and zzz');
    const table = makeTable(FOODS, COMPOSITES);
    const first = prepareMeal('50g oats and 1 banana', table, new Date(2026, 0, 5, 9, 5));
    if (!('meal' in first)) throw new Error('expected a meal');
    const [chip] = frequentMeals([{ ...emptyDay('2026-01-20'), meals: [first.meal] }], today);
    expect(prepareMeal(chip!, table, new Date())).toMatchObject({ meal: { cal: first.meal.cal, protein: first.meal.protein } });
  });
});
