// 0.2 storage-sync — tests with invented data
import { describe, it, expect } from 'vitest';
import { localStore, memoryBackend } from './index';
import { emptyDay, ZERO } from '../0.1-data-model';
import type { Food, Targets } from '../0.1-data-model';

const food = (key: string, over: object = {}): Food =>
  ({ key, per: 'g', macros: { ...ZERO, cal: 1 }, source: 'label', ...over }) as Food;
const targets: Targets = { cal: 2000, protein: 150, carb: 200, fat: 60, sugarMax: 40, fiberMin: 30 };

describe('localStore days', () => {
  it('starts empty, inserts, replaces by date, sorts, deletes', () => {
    const s = localStore(memoryBackend());
    expect(s.loadDays()).toEqual([]);
    s.saveDay(emptyDay('2030-01-02'));
    s.saveDay(emptyDay('2030-01-01'));
    const d = { ...emptyDay('2030-01-02'), notes: 'v2' };
    s.saveDay(d);
    expect(s.loadDays().map((x) => x.date)).toEqual(['2030-01-01', '2030-01-02']);
    expect(s.loadDays()[1]).toEqual(d);
    s.deleteDay('2030-01-01');
    expect(s.loadDays().map((x) => x.date)).toEqual(['2030-01-02']);
  });
  it('persists across store instances on one backend, under versioned keys', () => {
    const b = memoryBackend();
    localStore(b).saveDay(emptyDay('2030-01-01'));
    expect(b.getItem('macro.v1.days')).not.toBeNull();
    expect(localStore(b).loadDays()).toHaveLength(1);
  });
  it('reports a corrupt blob, survives, and keeps a copy instead of overwriting', () => {
    const b = memoryBackend();
    b.setItem('macro.v1.days', '{broken');
    const s = localStore(b);
    expect(s.loadDays()).toEqual([]);
    expect(s.problems()[0]).toContain('days');
    s.saveDay(emptyDay('2030-01-01'));
    expect(b.getItem('macro.v1.days.corrupt')).toBe('{broken');
  });
  it('keeps good days when one record is bad, and reports it', () => {
    const b = memoryBackend();
    b.setItem('macro.v1.days', JSON.stringify([{ date: '2030-01-01' }, { date: 'bad' }]));
    const s = localStore(b);
    expect(s.loadDays()).toHaveLength(1);
    expect(s.problems()).toHaveLength(1);
  });
});

describe('localStore foods and targets', () => {
  it('round-trips foods, composites and targets; null/empty when unset', () => {
    const s = localStore(memoryBackend());
    expect(s.loadFoods()).toEqual({ foods: [], composites: [] });
    expect(s.loadTargets()).toBeNull();
    const data = { foods: [food('rice')], composites: [{ key: 'lunch', expands: '100g rice' }] };
    s.saveFoods(data);
    s.saveTargets(targets);
    expect(s.loadFoods()).toEqual(data);
    expect(s.loadTargets()).toEqual(targets);
  });
  it('skips and reports bad foods', () => {
    const b = memoryBackend();
    const bad = [
      food('a', { per: 'oz' }),
      food('b', { macros: { ...ZERO, cal: -1 } }),
      food('c', { macros: { ...ZERO, fat: null } }),
      { per: 'g', macros: ZERO },
      food('good'),
    ];
    b.setItem('macro.v1.foods', JSON.stringify({ foods: bad, composites: [{ key: 1 }] }));
    const s = localStore(b);
    expect(s.loadFoods()).toEqual({ foods: [food('good')], composites: [] });
    expect(s.problems()).toHaveLength(5);
  });
  it('reports corrupt targets and returns null', () => {
    const b = memoryBackend();
    b.setItem('macro.v1.targets', JSON.stringify({ cal: 'x' }));
    const s = localStore(b);
    expect(s.loadTargets()).toBeNull();
    expect(s.problems()).toHaveLength(1);
  });
});
