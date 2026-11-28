// 6.5 app-state — tests (main.tsx wiring is not rendered: no jsdom)
import { describe, expect, it } from 'vitest';
import { emptyDay, type Food, type Meal } from '../../0-core/0.1-data-model/index';
import { localStore, memoryBackend } from '../../0-core/0.2-storage-sync/index';
import { addMeal, createApp, DEFAULT_TARGETS, localDate } from './index';

const meal = (o: Partial<Meal> = {}): Meal => ({ at: '08:00', name: 'oats', cal: 300, protein: 10, carb: 50, fat: 5, sugar: 1, fiber: 4, q: 100, ...o });
const at = (iso: string) => () => new Date(iso);

describe('6.5 pure logic', () => {
  it('formats the local date, not the UTC date', () => {
    expect(localDate(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
    expect(localDate(new Date(2026, 11, 31, 0, 1))).toBe('2026-12-31');
  });

  it('adds a meal, creating the day when missing, without mutating the input', () => {
    const days = [emptyDay('2026-01-04')];
    const { days: out, day } = addMeal(days, '2026-01-05', meal());
    expect(out.map((d) => d.date)).toEqual(['2026-01-04', '2026-01-05']);
    expect(day.meals).toHaveLength(1);
    expect(days).toHaveLength(1);
    expect(addMeal(out, '2026-01-05', meal({ name: 'egg' })).day.meals.map((m) => m.name)).toEqual(['oats', 'egg']);
  });
});

describe('6.5 createApp', () => {
  it('starts empty with default targets and no problems', () => {
    const s = createApp(localStore(memoryBackend()), at('2026-01-05T09:00:00')).snapshot();
    expect(s).toMatchObject({ days: [], targets: DEFAULT_TARGETS, today: '2026-01-05', problems: [], review: [], health: [], actions: [] });
  });

  it('logs a meal to today and persists it', () => {
    const backend = memoryBackend();
    const app = createApp(localStore(backend), at('2026-01-05T09:00:00'));
    app.logMeal(meal());
    app.logMeal(meal({ name: 'egg' }));
    expect(app.snapshot().days[0]!.meals).toHaveLength(2);
    const again = createApp(localStore(backend), at('2026-01-05T20:00:00')).snapshot();
    expect(again.days[0]).toMatchObject({ date: '2026-01-05' });
    expect(again.days[0]!.meals.map((m) => m.name)).toEqual(['oats', 'egg']);
  });

  it('reads today per snapshot so a long-open app rolls over at midnight', () => {
    let now = new Date('2026-01-05T23:59:00');
    const app = createApp(localStore(memoryBackend()), () => now);
    expect(app.snapshot().today).toBe('2026-01-05');
    now = new Date('2026-01-06T00:01:00');
    expect(app.snapshot().today).toBe('2026-01-06');
  });

  it('reports corrupt data and keeps a copy', () => {
    const backend = memoryBackend();
    backend.setItem('macro.v1.days', '{not json');
    const app = createApp(localStore(backend), at('2026-01-05T09:00:00'));
    expect(app.snapshot().problems.length).toBeGreaterThan(0);
    app.logMeal(meal());
    expect(backend.getItem('macro.v1.days.corrupt.0')).toBe('{not json');
  });

  it('two instances on one store both keep their meals (re-reads before saving)', () => {
    const backend = memoryBackend();
    const a = createApp(localStore(backend), at('2026-01-05T09:00:00'));
    const b = createApp(localStore(backend), at('2026-01-05T09:00:00'));
    a.logMeal(meal({ name: 'from a' }));
    b.logMeal(meal({ name: 'from b' }));
    const disk = createApp(localStore(backend), at('2026-01-05T10:00:00')).snapshot().days[0]!;
    expect(disk.meals.map((m) => m.name)).toEqual(['from a', 'from b']);
    expect(b.snapshot().days[0]!.meals).toHaveLength(2);
  });

  it('reload() picks up changes made elsewhere and the new date', () => {
    const backend = memoryBackend();
    const a = createApp(localStore(backend), at('2026-01-05T09:00:00'));
    createApp(localStore(backend), at('2026-01-05T09:00:00')).logMeal(meal());
    expect(a.snapshot().days).toHaveLength(0);
    a.reload();
    expect(a.snapshot().days).toHaveLength(1);
  });

  it('a food table that cannot be built does not blank the app', () => {
    const backend = memoryBackend();
    const f = { key: 'x', per: 'g', source: 'label', macros: { cal: 1, protein: 0, carb: 0, fat: 0, sugar: 0, fiber: 0 } };
    backend.setItem('macro.v1.foods', JSON.stringify({ foods: [f, f], composites: [] }));
    const s = createApp(localStore(backend), at('2026-01-05T09:00:00')).snapshot();
    expect(s.problems.some((p) => p.startsWith("Food table couldn't be read: "))).toBe(true);
    expect(s.targets).toEqual(DEFAULT_TARGETS);
  });
});

describe('6.5 saveFood / deleteFood', () => {
  const food = (key: string, o: Partial<Food> = {}): Food =>
    ({ key, per: 'g', macros: { cal: 1, protein: 0.1, carb: 0, fat: 0, sugar: 0, fiber: 0 }, source: 'label', ...o });
  const fresh = () => { const backend = memoryBackend(); return { backend, app: createApp(localStore(backend), at('2026-01-05T09:00:00')) }; };

  it('adds a food, persists it and updates the table', () => {
    const { backend, app } = fresh();
    expect(app.saveFood(food('honey', { aliases: ['hny'] }))).toEqual({ error: null, dropped: [] });
    expect(app.snapshot().table.foods.get('hny')?.key).toBe('honey');
    expect(localStore(backend).loadFoods().foods.map((f) => f.key)).toEqual(['honey']);
  });

  it('replaces the old entry on rename', () => {
    const { app } = fresh();
    app.saveFood(food('honey'));
    app.saveFood(food('manuka'), 'honey');
    expect([...app.snapshot().table.foods.keys()]).toEqual(['manuka']);
  });

  it('rejects a duplicate key or alias, saving nothing', () => {
    const { backend, app } = fresh();
    app.saveFood(food('honey'));
    expect(app.saveFood(food('syrup', { aliases: ['honey'] })).error).toMatch(/duplicate key "honey"/);
    expect(app.saveFood(food('jam', { macros: { cal: -1, protein: 0, carb: 0, fat: 0, sugar: 0, fiber: 0 } })).error).toMatch(/negative cal/);
    expect(localStore(backend).loadFoods().foods).toHaveLength(1);
  });

  it('keeps composites and re-reads the store, so another tab\'s food is not lost', () => {
    const { backend, app } = fresh();
    localStore(backend).saveFoods({ foods: [food('oats')], composites: [{ key: 'usual', expands: '1 oats' }] });
    app.saveFood(food('honey'));
    const saved = localStore(backend).loadFoods();
    expect(saved.foods.map((f) => f.key).sort()).toEqual(['honey', 'oats']);
    expect(saved.composites).toHaveLength(1);
  });

  it('reports saved foods it could not read instead of dropping them silently', () => {
    const { backend, app } = fresh();
    const bad = { ...food('stew'), per: 'bowl' };
    backend.setItem('macro.v1.foods', JSON.stringify({ foods: [food('oats'), food('oats'), bad], composites: [] }));
    const r = app.saveFood(food('honey'));
    expect(r.error).toBeNull();
    expect(r.dropped).toHaveLength(2);
    expect(r.dropped.join(' ')).toMatch(/stew/);
    expect(r.dropped.join(' ')).toMatch(/duplicate key "oats"/);
    expect(app.deleteFood('honey').dropped).toEqual([]);
    expect(app.saveFood(food('milk')).dropped).toEqual([]);
  });

  it('deletes a food', () => {
    const { backend, app } = fresh();
    app.saveFood(food('honey'));
    app.deleteFood('honey');
    expect(app.snapshot().table.foods.size).toBe(0);
    expect(localStore(backend).loadFoods().foods).toEqual([]);
  });
});

describe('6.5 saveTargets', () => {
  const targets = { cal: 2300, protein: 160, carb: 250, fat: 70, sugarMax: 55, fiberMin: 32 };
  const intake = { weightKg: 80, heightCm: 178, ageYears: 35, sex: 'male', activity: 'moderate', goal: 'maintain' } as const;

  it('starts unsaved, then persists targets and the profile', () => {
    const backend = memoryBackend();
    const app = createApp(localStore(backend));
    expect(app.snapshot()).toMatchObject({ targetsSaved: false, profile: null });
    app.saveTargets(targets, intake);
    expect(app.snapshot()).toMatchObject({ targets, targetsSaved: true, profile: intake });
    expect(createApp(localStore(backend)).snapshot()).toMatchObject({ targets, targetsSaved: true, profile: intake });
  });

  it('saves targets without a profile', () => {
    const app = createApp(localStore(memoryBackend()));
    app.saveTargets(targets);
    expect(app.snapshot()).toMatchObject({ targets, targetsSaved: true, profile: null });
  });

  it('refuses an invalid profile and writes nothing', () => {
    const backend = memoryBackend();
    const app = createApp(localStore(backend));
    expect(() => app.saveTargets(targets, { ...intake, ageYears: 5 })).toThrow(/age/);
    expect(app.snapshot().targetsSaved).toBe(false);
    expect(backend.getItem('macro.v1.targets')).toBeNull();
  });
});
