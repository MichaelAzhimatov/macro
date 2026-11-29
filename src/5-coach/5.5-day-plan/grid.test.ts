// 5.5 day-plan — tests: sorting foods into roles and building one meal's grid
import { describe, expect, it } from 'vitest';
import { makeTable } from '../../1-nutrition/1.2-food-table';
import { closers } from '../../1-nutrition/1.5-closer';
import { BALANCED, TARGETS } from './fixtures';
import { mealGrid, roles } from './grid';
import { allowed } from './allergens';

describe('roles and grid', () => {
  const r = roles(BALANCED, {});
  it('sorts foods into protein, carb, fat and produce', () => {
    expect(r.protein.map((f) => f.key)).toEqual(['chicken breast', 'egg', 'greek yogurt']);
    expect(r.carb.map((f) => f.key)).toEqual(['oats', 'rice']);
    expect(r.fat.map((f) => f.key)).toEqual(['olive oil']);
    expect(r.produce.map((f) => f.key)).toEqual(['broccoli', 'orange']);
  });
  it('uses unit counts for per-unit foods and gram steps set by kcal', () => {
    const grid = mealGrid(r, 0);
    expect(mealGrid(r, 1).find((x) => x.key === 'orange')?.qty).toEqual([0, 1, 2, 3]);
    expect(grid.find((x) => x.key === 'olive oil')?.qty).toEqual([0, 5, 10, 15, 20]);
    expect(grid.find((x) => x.key === 'chicken breast')?.qty).toEqual([0, 60, 120, 180, 240]);   // 400 kcal cap
    expect(mealGrid(r, 0, true).find((x) => x.key === 'chicken breast')?.qty).toHaveLength(9);   // finer for the last meal
  });
  it('rotates the protein and carb foods from meal to meal', () => {
    expect(mealGrid(r, 0).map((x) => x.key)).not.toEqual(mealGrid(r, 1).map((x) => x.key));
  });
  it('matches avoid words on keys and aliases', () => {
    expect(allowed(BALANCED[2]!, ['eggs'])).toBe(false);
    expect(allowed(BALANCED[0]!, ['Chicken'])).toBe(false);
    expect(allowed(BALANCED[3]!, ['chicken'])).toBe(true);
  });
  it('searches a 6-food grid in under 200 ms', () => {
    const grid = mealGrid(r, 0);
    expect(grid).toHaveLength(6);
    const t0 = performance.now();
    closers({ cal: 0, protein: 0, carb: 0, fat: 0, sugar: 0, fiber: 0 }, { ...TARGETS, cal: 500, protein: 35, carb: 52, fat: 16 }, makeTable(BALANCED, []), grid, 1);
    expect(performance.now() - t0).toBeLessThan(200);
  });
});
