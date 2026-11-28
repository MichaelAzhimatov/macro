// 6.6 today-screen — tests for the pure logic (the component is not rendered: no jsdom)
import { describe, expect, it } from 'vitest';
import type { Meal, Targets } from '../../0-core/0.1-data-model/index';
import { mealMeta, todayRows } from './index';

const T: Targets = { cal: 2000, protein: 100, carb: 200, fat: 70, sugarMax: 40, fiberMin: 30 };
const meal = (o: Partial<Meal> = {}): Meal => ({ at: '08:00', name: 'oats', cal: 300, protein: 10, carb: 50, fat: 5, sugar: 1, fiber: 4, q: 100, ...o });

describe('6.6 mealMeta', () => {
  it('shows time, calories and macros', () => {
    expect(mealMeta(meal())).toBe('08:00 · 300 cal · 10p 50c 5f');
  });
  it('shows a dash when the time is unknown', () => {
    expect(mealMeta(meal({ at: null }))).toMatch(/^– · 300 cal/);
  });
});

describe('6.6 todayRows', () => {
  it('lists all six numbers: eaten, target, left, over', () => {
    const rows = todayRows([meal(), meal({ cal: 2000, sugar: 45, fiber: 1.25 })], T);
    expect(rows.map((r) => r.name)).toEqual(['cal', 'protein', 'carb', 'fat', 'sugar', 'fiber']);
    expect(rows[0]).toEqual({ name: 'cal', eaten: 2300, target: 2000, left: -300, over: true });
    expect(rows[1]).toEqual({ name: 'protein', eaten: 20, target: 100, left: 80, over: false });
    expect(rows[4]).toMatchObject({ name: 'sugar', eaten: 46, target: 40, over: true });
    expect(rows[5]).toMatchObject({ name: 'fiber', eaten: 5.3, target: 30, left: 24.7, over: false });
  });
  it('only cal, carb, fat and sugar can be over; protein and fiber never are', () => {
    const rows = todayRows([meal({ cal: 3000, protein: 300, carb: 500, fat: 200, sugar: 90, fiber: 35 })], T);
    expect(rows.map((r) => [r.name, r.over])).toEqual([
      ['cal', true], ['protein', false], ['carb', true], ['fat', true], ['sugar', true], ['fiber', false],
    ]);
    expect(rows[5]).toMatchObject({ eaten: 35, left: -5 });
  });
  it('needs no meals and ignores holes', () => {
    expect(todayRows([], T)[0]).toMatchObject({ eaten: 0, left: 2000 });
    expect(todayRows([null, meal()] as never, T)[0]!.eaten).toBe(300);
  });
});
