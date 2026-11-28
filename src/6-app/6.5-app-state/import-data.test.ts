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
    expect(r.dropped[0]).toMatch(/^not saved: bad \(file entry invalid: /);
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

describe('6.5 importFoods with a bad file', () => {
  it('never wipes good stored foods: failed entries leave the stored ones untouched and are listed', () => {
    const backend = memoryBackend();
    backend.setItem('macro.v1.foods', JSON.stringify({
      foods: [food('oats', { macros: { ...macros, cal: 4 } }), food('rice', { macros: { ...macros, cal: 1.3 } })],
      composites: [{ key: 'brekkie', expands: '50g oats' }],
    }));
    const app = createApp(localStore(backend), at);
    const r = app.importFoods(
      [food('Oats', { macros: { ...macros, cal: -1 } }), { ...food('rice'), per: 'cup' } as unknown as Food, food('milk')],
      [{ key: 'brekkie', expands: '' }],
    );
    expect(r.saved).toBe(1);   // milk
    expect(r.dropped).toHaveLength(3);
    expect(r.dropped.every((d) => d.startsWith('kept yours: '))).toBe(true);
    const t = createApp(localStore(backend), at).snapshot().table;
    expect(t.foods.get('oats')!.macros.cal).toBe(4);
    expect(t.foods.get('rice')!.macros.cal).toBe(1.3);
    expect(t.composites.get('brekkie')).toBe('50g oats');
    expect(t.foods.has('milk')).toBe(true);
  });
});

describe('6.5 exportAll', () => {
  it('writes everything as one JSON text, nothing missing', () => {
    const app = createApp(localStore(memoryBackend()), at);
    app.logMeal(meal('x'));
    app.saveFood(food('oats'));
    const out = JSON.parse(app.exportAll());
    expect(Object.keys(out).sort()).toEqual(['actions', 'aliases', 'composites', 'customExercises', 'days', 'exportedAt', 'foods', 'health', 'kept', 'profile', 'review', 'routines', 'session', 'targets', 'version']);
    expect(out.days[0].meals[0].name).toBe('x');
    expect(out.foods.map((f: Food) => f.key)).toEqual(['oats']);
    expect(out.exportedAt).toBe('2026-01-05');
  });

  it('includes the running workout, the kept-aside copies, and lists read fresh from the store', () => {
    const backend = memoryBackend();
    backend.setItem('macro.v1.days', '{not json');
    const app = createApp(localStore(backend), at);
    app.logMeal(meal('x'));   // saving over the unreadable blob keeps a copy aside
    app.workout.start(null);
    backend.setItem('macro.v1.review', JSON.stringify([{ id: 'r', title: 'T', status: 'open', summary: 's', date: '2026-01-01' }]));   // written after start-up
    const out = JSON.parse(app.exportAll());
    expect(out.kept['days.corrupt.0']).toBe('{not json');
    expect(out.session).toMatchObject({ name: 'Workout' });
    expect(out.review.map((r: { id: string }) => r.id)).toEqual(['r']);
  });
});
