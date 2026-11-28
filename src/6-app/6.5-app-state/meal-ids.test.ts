// 6.5 app-state — meals get an id when logged, and deleting one leaves a tombstone
import { describe, it, expect } from 'vitest';
import { addMeal, removeMeal } from './state';
import { newId, type Meal } from '../../0-core/0.1-data-model/index';

const meal = (o: Partial<Meal> = {}): Meal => ({ at: '08:00', name: 'oats', cal: 300, protein: 10, carb: 50, fat: 5, sugar: 1, fiber: 4, q: 100, ...o });

describe('meal identity', () => {
  it('logging gives each meal its own id, even two identical ones', () => {
    const one = addMeal([], '2030-01-01', meal());
    const two = addMeal(one.days, '2030-01-01', meal());
    const ids = two.day.meals.map((m) => m.id);
    expect(ids.every(Boolean)).toBe(true);
    expect(new Set(ids).size).toBe(2);
    expect(two.day.meals[0]!.rev).toBe(0);
  });
  it('deleting records the id as a tombstone', () => {
    const { days, day } = addMeal([], '2030-01-01', meal());
    const gone = removeMeal(days, '2030-01-01', 0, day.meals[0]!)!;
    expect(gone.day.meals).toEqual([]);
    expect(gone.day.deleted).toEqual([day.meals[0]!.id]);
  });
  it('ids made one after another sort in the order they were made', () => {
    const ids = Array.from({ length: 50 }, () => newId());
    expect([...ids].sort()).toEqual(ids);
    expect(new Set(ids).size).toBe(50);
  });
});
