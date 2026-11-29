// 6.5 app-state — tests: importing days and foods, and the all-data export
import { describe, expect, it } from 'vitest';
import { emptyDay, type Food } from '../../0-core/0.1-data-model/index';
import { localStore, memoryBackend } from '../../0-core/0.2-storage-sync/index';
import { cleanWeights, createApp } from './index';
import { validateProfile } from './targets';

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

describe('6.5 imported weights', () => {
  const w = (date: string, lb: number) => ({ ...emptyDay(date), weight: { lb, at: null }, meals: [meal('x')] });
  it('only 50-700 lb weights are imported; the rest of that day still is, and a warning says so', () => {
    const r = cleanWeights([w('2026-11-27', 999), w('2026-11-28', 167.44), w('2026-11-29', 49.9), emptyDay('2026-11-30')]);
    expect(r.warnings).toEqual(['2026-11-27: weight 999 not imported (outside 50–700 lb)', '2026-11-29: weight 49.9 not imported (outside 50–700 lb)']);
    expect(r.days.map((d) => d.weight.lb)).toEqual([null, 167.4, null, null]);
    expect(r.days[0]!.meals).toHaveLength(1);
  });
  it('importDays does not store them', () => {
    const app = createApp(localStore(memoryBackend()), at);
    app.importDays([w('2026-11-27', 999), w('2026-11-28', 170)]);
    expect(app.snapshot().days.map((d) => d.weight.lb)).toEqual([null, 170]);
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
    expect(Object.keys(out).sort()).toEqual(['actions', 'aliases', 'composites', 'context', 'customExercises', 'days', 'exportedAt', 'favourites', 'foodPrefs', 'foods', 'health', 'kept', 'labs', 'plan', 'profile', 'review', 'routines', 'session', 'targets', 'version']);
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

  it('includes the food preferences row', () => {
    const backend = memoryBackend();
    const prefs = { id: 'food-prefs', meals: 4, allergies: ['made-up nut'], avoid: [], lastCheckIn: '2026-01-01' };
    backend.setItem('macro.v1.foodPrefs', JSON.stringify([prefs]));
    expect(JSON.parse(createApp(localStore(backend), at).exportAll()).foodPrefs).toEqual(prefs);
    expect(JSON.parse(createApp(localStore(memoryBackend()), at).exportAll()).foodPrefs).toBeNull();
  });

  it('includes the chosen plan and a kept-aside copy of an unreadable one', () => {
    const backend = memoryBackend();
    const plan = { id: 'plan', optionId: 'o', title: 'Made-up plan', schedule: { mon: ['a'] }, createdAt: '2026-01-05T08:00:00Z' };
    backend.setItem('macro.v1.plan', JSON.stringify([plan]));
    expect(JSON.parse(createApp(localStore(backend), at).exportAll()).plan).toEqual(plan);
    const store = localStore(memoryBackend());
    expect(JSON.parse(createApp(store, at).exportAll()).plan).toBeNull();
  });

  it('includes an unreadable old-layout day, which stays kept under its own key', () => {
    const backend = memoryBackend();
    backend.setItem('macro.v1.day.2026-01-05', '{broken day');
    const app = createApp(localStore(backend), at);
    app.logMeal(meal('x'));   // today is 2026-01-05: the day is now rows; the old key is never overwritten
    expect(JSON.parse(app.exportAll()).kept['v1.day.2026-01-05']).toBe('{broken day');
  });

  it('reads the profile from the store and keeps its aside copies', () => {
    const backend = memoryBackend();
    const intake = { weightKg: 80, heightCm: 178, ageYears: 35, sex: 'male', activity: 'moderate', goal: 'maintain' };
    backend.setItem('macro.v1.profile', JSON.stringify([intake]));
    const app = createApp(localStore(backend), at);
    localStore(backend).saveList('profile', [{ ...intake, goal: 'lose' } as never], validateProfile);   // changed after start-up, by another tab
    expect(JSON.parse(app.exportAll()).profile.goal).toBe('lose');
    backend.setItem('macro.v1.profile.corrupt.0', '[broken');
    expect(JSON.parse(app.exportAll()).kept['profile.corrupt.0']).toBe('[broken');
  });
});
