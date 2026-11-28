// 6.5 app-state — tests for saving foods and targets
import { describe, expect, it } from 'vitest';
import type { Food } from '../../0-core/0.1-data-model/index';
import { localStore, memoryBackend } from '../../0-core/0.2-storage-sync/index';
import { createApp } from './index';

const at = (iso: string) => () => new Date(iso);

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

  it('keeps a copy of the stored blob before a save that drops entries, and not otherwise', () => {
    const { backend, app } = fresh();
    app.saveFood(food('milk'));
    expect(backend.getItem('macro.v1.foods.corrupt.0')).toBeNull();
    const blob = JSON.stringify({ foods: [food('oats'), food('oats')], composites: [] });
    backend.setItem('macro.v1.foods', blob);
    expect(app.saveFood(food('honey')).dropped).toHaveLength(1);
    expect(backend.getItem('macro.v1.foods.corrupt.0')).toBe(blob);
    expect(app.deleteFood('honey').dropped).toEqual([]);
    expect(backend.getItem('macro.v1.foods.corrupt.1')).toBeNull();
  });

  it('stores keys and aliases normalised, and clashes on any spelling', () => {
    const { backend, app } = fresh();
    expect(app.saveFood(food('  Honey  Jar ', { aliases: [' HNY '] })).error).toBeNull();
    expect(localStore(backend).loadFoods().foods[0]).toMatchObject({ key: 'honey jar', aliases: ['hny'] });
    expect(app.saveFood(food('HONEY JAR')).error).toMatch(/duplicate key "honey jar"/);
    expect(app.saveFood(food('syrup', { aliases: ['Hny'] })).error).toMatch(/duplicate key "hny"/);
    expect(app.saveFood(food('Maple Jar'), ' HONEY  jar ').error).toBeNull();
    expect(app.snapshot().table.foods.has('honey jar')).toBe(false);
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
    expect(app.saveTargets(targets, intake)).toEqual({ error: null });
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
    expect(app.saveTargets(targets, { ...intake, ageYears: 5 }).error).toMatch(/age/);
    expect(app.snapshot().targetsSaved).toBe(false);
    expect(backend.getItem('macro.v1.targets')).toBeNull();
  });

  it('refuses targets that are not six finite numbers of 0 or more, writing nothing', () => {
    const backend = memoryBackend();
    const app = createApp(localStore(backend));
    for (const bad of [{ ...targets, cal: NaN }, { ...targets, fat: -1 }, { cal: 2000 }, { ...targets, carb: Infinity }, null]) {
      expect(app.saveTargets(bad as never).error).toMatch(/targets/);
    }
    expect(backend.getItem('macro.v1.targets')).toBeNull();
    expect(app.snapshot().targetsSaved).toBe(false);
  });

  it('re-runs the starting-targets check and refuses a profile 5.2 would refuse', () => {
    const backend = memoryBackend();
    const app = createApp(localStore(backend));
    const risky = { weightKg: 45.36, heightCm: 147.3, ageYears: 80, sex: 'female', activity: 'sedentary', goal: 'lose', rate: 0.2 } as const;
    expect(app.saveTargets(targets, risky).error).toMatch(/speak with a doctor/);
    expect(backend.getItem('macro.v1.targets')).toBeNull();
    expect(backend.getItem('macro.v1.profile')).toBeNull();
    expect(app.snapshot()).toMatchObject({ targetsSaved: false, profile: null });
  });
});
