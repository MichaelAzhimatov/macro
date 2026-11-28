// 0.1 data model — tests
import { describe, expect, it } from 'vitest';
import { emptyDay, weekday } from './index';

describe('0.1 data model', () => {
  it('builds an empty day with every field present', () => {
    const d = emptyDay('2026-01-05');
    expect(d.date).toBe('2026-01-05');
    expect(d.meals).toEqual([]);
    expect(d.training).toEqual([]);
    expect(d.weight).toEqual({ lb: null, at: null });
  });

  it('gives each day its own arrays', () => {
    const a = emptyDay('2026-01-05');
    a.meals.push({ at: null, name: 'x', cal: 1, protein: 0, carb: 0, fat: 0, sugar: 0, fiber: 0, q: 100 });
    expect(emptyDay('2026-01-05').meals).toEqual([]);
  });

  it('names weekdays without time-zone drift', () => {
    expect(weekday('2026-01-05')).toBe('Mon');
    expect(weekday('2026-11-27')).toBe('Fri');
  });
});

it('a blank day has no body measurements and no measurement time', () => {
  expect(emptyDay('2030-01-01')).toMatchObject({ body: {}, bodyAt: null });
});
