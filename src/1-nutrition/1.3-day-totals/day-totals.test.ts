// 1.3 day-totals — tests
import { describe, expect, it } from 'vitest';
import { emptyDay, type Meal, type Targets } from '../../0-core/0.1-data-model/index';
import { dayTotals, itemisedShare, remaining } from './index';

const meal = (o: Partial<Meal> = {}): Meal => ({ at: null, name: 'x', cal: 0, protein: 0, carb: 0, fat: 0, sugar: 0, fiber: 0, q: 100, ...o });
const dayOf = (meals: unknown[]) => ({ ...emptyDay('2026-01-05'), meals: meals as Meal[] });
const T: Targets = { cal: 2000, protein: 150, carb: 200, fat: 70, sugarMax: 40, fiberMin: 30 };

describe('1.3 dayTotals', () => {
  it('sums meals, integers except fiber to 1 decimal', () => {
    const t = dayTotals(dayOf([meal({ cal: 100.4, protein: 10.4, fiber: 2.26 }), meal({ cal: 200.4, protein: 5.4, fiber: 1.1 })]));
    expect(t).toEqual({ cal: 301, protein: 16, carb: 0, fat: 0, sugar: 0, fiber: 3.4 });
  });
  it('is all zero for an empty day', () => {
    expect(dayTotals(emptyDay('2026-01-05')).cal).toBe(0);
  });
  it('survives holes, null meals and non-numeric fields', () => {
    const holey = [meal({ cal: 100 }), null, undefined, , 'junk', meal({ cal: 'abc' as unknown as number, protein: '12' as unknown as number, fat: NaN })];
    const t = dayTotals(dayOf(holey));
    expect(t.cal).toBe(100);
    expect(t.protein).toBe(12);
    expect(t.fat).toBe(0);
  });
});

describe('1.3 remaining', () => {
  it('is target minus eaten, using sugarMax and fiberMin', () => {
    const r = remaining({ cal: 500, protein: 40, carb: 50, fat: 20, sugar: 45, fiber: 10.5 }, T);
    expect(r).toEqual({ cal: 1500, protein: 110, carb: 150, fat: 50, sugar: -5, fiber: 19.5 });
  });
});

describe('1.3 itemisedShare', () => {
  it('weights q by calories', () => {
    expect(itemisedShare(dayOf([meal({ cal: 900, q: 100 }), meal({ cal: 100, q: 0 })]))).toBe(90);
  });
  it('is 0 with no calories or bad data', () => {
    expect(itemisedShare(dayOf([]))).toBe(0);
    expect(itemisedShare(dayOf([null, meal({ cal: 0, q: 80 })]))).toBe(0);
  });
  it('stays within 0-100 and ignores negative calories', () => {
    expect(itemisedShare(dayOf([meal({ cal: 500, q: 100 }), meal({ cal: -400, q: 0 })]))).toBe(100);
    expect(itemisedShare(dayOf([meal({ cal: true as unknown as number, q: 100 })]))).toBe(0);
  });
  it('treats booleans, arrays, objects and negatives as 0 in totals', () => {
    const bad = [true, [5], { a: 1 }, -50] as unknown as number[];
    expect(dayTotals(dayOf(bad.map((cal) => meal({ cal }))))).toEqual({ cal: 0, protein: 0, carb: 0, fat: 0, sugar: 0, fiber: 0 });
  });
});
