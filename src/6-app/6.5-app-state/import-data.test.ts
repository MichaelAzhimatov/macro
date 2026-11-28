// 6.5 app-state — tests: importing days and foods, and the all-data export
import { describe, expect, it } from 'vitest';
import { emptyDay, type Food } from '../../0-core/0.1-data-model/index';
import { localStore, memoryBackend } from '../../0-core/0.2-storage-sync/index';
import { createApp } from './index';

const at = () => new Date('2026-01-05T09:00:00');
const macros = { cal: 1, protein: 0, carb: 0, fat: 0, sugar: 0, fiber: 0 };
const food = (key: string, o: Partial<Food> = {}): Food => ({ key, per: 'g', source: 'label', macros, ...o });
const meal = (name: string) => ({ at: '08:00', name, cal: 100, protein: 1, carb: 1, fat: 1, sugar: 0, fiber: 0, q: 100 });

describe('6.5 importDays', () => {
  it('merges into what is stored, saving only changed days, and is safe to repeat', () => {
    const backend = memoryBackend();
    const app = createApp(localStore(backend), at);
    app.logMeal(meal('mine'));
    const file = [{ ...emptyDay('2026-01-05'), meals: [meal('theirs')] }, { ...emptyDay('2026-01-04'), meals: [meal('old')] }];
    const r = app.importDays(file);
    expect(r).toMatchObject({ added: 1, merged: 1, newMeals: 2 });
    const days = createApp(localStore(backend), at).snapshot().days;
    expect(days.map((d) => d.date)).toEqual(['2026-01-04', '2026-01-05']);
    expect(days[1]!.meals.map((m) => m.name)).toEqual(['mine', 'theirs']);
    expect(app.importDays(file)).toMatchObject({ added: 0, merged: 0, newMeals: 0 });
  });
});

describe('6.5 importFoods', () => {
  it('adds foods to the table, replaces the same name, and lists what was dropped', () => {
    const app = createApp(localStore(memoryBackend()), at);
    app.saveFood(food('oats'));
    const r = app.importFoods([food('oats', { macros: { ...macros, cal: 3 } }), food('milk'), food('bad', { macros: { ...macros, cal: -1 } })], []);
    expect(r.saved).toBe(2);
    expect(r.dropped).toHaveLength(1);
    const foods = [...new Set(app.snapshot().table.foods.values())];
    expect(foods.map((f) => f.key).sort()).toEqual(['milk', 'oats']);
    expect(app.snapshot().table.foods.get('oats')!.macros.cal).toBe(3);
  });
  it('keeps imported composites', () => {
    const app = createApp(localStore(memoryBackend()), at);
    app.importFoods([food('oats'), food('milk')], [{ key: 'breakfast', expands: '50g oats + 200g milk' }]);
    expect(app.snapshot().table.composites.has('breakfast')).toBe(true);
  });
});

describe('6.5 exportAll', () => {
  it('writes everything as one JSON text, nothing missing', () => {
    const app = createApp(localStore(memoryBackend()), at);
    app.logMeal(meal('x'));
    app.saveFood(food('oats'));
    const out = JSON.parse(app.exportAll());
    expect(Object.keys(out).sort()).toEqual(['actions', 'aliases', 'composites', 'customExercises', 'days', 'exportedAt', 'foods', 'health', 'profile', 'review', 'routines', 'targets', 'version']);
    expect(out.days[0].meals[0].name).toBe('x');
    expect(out.foods.map((f: Food) => f.key)).toEqual(['oats']);
    expect(out.exportedAt).toBe('2026-01-05');
  });
});
