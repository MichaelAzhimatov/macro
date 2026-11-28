// 0.2 storage-sync — tests for merging: nothing is lost, nothing deleted returns, every device reaches the same answer
import { describe, it, expect } from 'vitest';
import { localStore, memoryBackend } from './index';
import { mergeDay, mergeFoods, mergeTargets, DELETE_JUMP } from './merge';
import { emptyDay, ZERO } from '../0.1-data-model';
import type { Day, Meal } from '../0.1-data-model';
import { importJson } from '../0.3-import-export';

const meal = (id: string, name = id, rev = 0, cal = 100): Meal => ({ id, rev, at: '08:00', name, ...ZERO, cal, q: 100 });
const day = (over: Partial<Day> = {}): Day => ({ ...emptyDay('2030-01-01'), ...over });
const food = (key: string, cal = 1, rev?: number) => ({ key, per: 'g' as const, macros: { ...ZERO, cal }, source: 'label' as const, ...(rev === undefined ? {} : { rev }) });
const ids = (d: Day) => d.meals.map((m) => m.id);

describe('mergeDay', () => {
  const a = day({ meals: [meal('a'), meal('same', 'x', 1, 200)], deleted: ['gone'] });
  const b = day({ meals: [meal('b'), meal('same', 'x', 2, 300), meal('gone')], notes: 'b', revs: { weight: 0, sleep: 0, body: 0, session: 0, notes: 1 } });
  it('keeps the meals of both sides, the higher rev of an edited one, and drops what either side deleted', () => {
    const m = mergeDay(a, b);
    expect(ids(m)).toEqual(['a', 'b', 'same']);
    expect(m.meals.find((x) => x.id === 'same')!.cal).toBe(300);
    expect(m.deleted).toEqual(['gone']);
    expect(m.notes).toBe('b');
  });
  it('is the same in either order, and merging with itself changes nothing', () => {
    expect(mergeDay(a, b)).toEqual(mergeDay(b, a));
    const m = mergeDay(a, b);
    expect(mergeDay(m, m)).toEqual(m);
    expect(mergeDay(m, a)).toEqual(m);
  });
  it('the same rev with different content picks one answer on every device', () => {
    const x = day({ meals: [meal('e', 'e', 3, 111)] }), y = day({ meals: [meal('e', 'e', 3, 222)] });
    expect(mergeDay(x, y)).toEqual(mergeDay(y, x));
    expect(mergeDay(x, y).meals).toHaveLength(1);
  });
  it('identical meals with different ids stay two meals', () => {
    expect(ids(mergeDay(day({ meals: [meal('1', 'toast')] }), day({ meals: [meal('2', 'toast')] })))).toEqual(['1', '2']);
  });
});

describe('mergeFoods / mergeTargets', () => {
  it('foods merge by key, higher rev wins, a delete outranks ordinary edits, a re-add outranks the delete', () => {
    const del = { 'f:rice': 0 + DELETE_JUMP };
    const m = mergeFoods({ foods: [food('rice', 5, 4), food('a')], composites: [] }, { foods: [food('b')], composites: [], deleted: del });
    expect(m.foods.map((f) => f.key)).toEqual(['a', 'b']);
    expect(mergeFoods({ foods: [food('rice', 9, DELETE_JUMP + 1)], composites: [] }, { foods: [], composites: [], deleted: del }).foods).toHaveLength(1);
    expect(mergeFoods(m, { foods: [], composites: [] })).toEqual(m);
  });
  it('targets: the higher rev wins, in either order', () => {
    const t = { cal: 1, protein: 1, carb: 1, fat: 1, sugarMax: 1, fiberMin: 1 };
    expect(mergeTargets({ ...t, rev: 2 }, { ...t, cal: 9, rev: 1 })).toEqual({ ...t, rev: 2 });
    expect(mergeTargets({ ...t, cal: 9, rev: 1 }, { ...t, rev: 2 })).toEqual({ ...t, rev: 2 });
    expect(mergeTargets(null, null)).toBeNull();
  });
});

describe('the store applies the rules', () => {
  it('everything read back has an id and a rev, including meals saved without one', () => {
    const s = localStore(memoryBackend());
    const bare = { at: '08:00', name: 'toast', ...ZERO, cal: 1, q: 100 };
    s.saveDay(day({ meals: [bare, bare], training: [{ at: null, exercise: 'squat', sets: [[100, 5]] }] }));
    const d = s.loadDays()[0]!;
    expect(d.meals).toHaveLength(2);                                  // two identical meals are two meals
    expect(new Set(d.meals.map((m) => m.id)).size).toBe(2);
    for (const x of [...d.meals, ...d.training]) { expect(typeof x.id).toBe('string'); expect(typeof x.rev).toBe('number'); }
    expect(importJson('[{"date":"2030-01-01","meals":[{"name":"a"}]}]').days[0]!.meals[0]).toMatchObject({ rev: 0 });
  });
  it('an edit bumps the rev; saving the same thing again does not; a stale save cannot delete', () => {
    const s = localStore(memoryBackend());
    s.saveDay(day({ meals: [meal('a', 'a', 0, 100), meal('b')] }));
    s.saveDay(day({ meals: [meal('a', 'a', 0, 150)] }));                    // an old copy: 'b' is missing from it
    const d = s.loadDays()[0]!;
    expect(d.meals.find((m) => m.id === 'a')).toMatchObject({ cal: 150, rev: 1 });
    expect(ids(d)).toEqual(['a', 'b']);
    s.saveDay(d);
    expect(s.loadDays()[0]!.meals.find((m) => m.id === 'a')!.rev).toBe(1);
  });
  it('a delete is a tombstone that a stale copy cannot undo', () => {
    const s = localStore(memoryBackend());
    s.saveDay(day({ meals: [meal('a'), meal('b')] }));
    s.saveDay(day({ meals: [meal('b')], deleted: ['a'] }));
    s.saveDay(day({ meals: [meal('a'), meal('b')] }));
    expect(ids(s.loadDays()[0]!)).toEqual(['b']);
    expect(s.loadDays()[0]!.deleted).toEqual(['a']);
  });
  it('deleting a day tombstones its meals and clears its fields, and keeps the record', () => {
    const s = localStore(memoryBackend());
    s.saveDay(day({ meals: [meal('a')], weight: { lb: 150, at: null }, notes: 'n' }));
    s.deleteDay('2030-01-01');
    expect(s.loadDays()[0]).toMatchObject({ meals: [], deleted: ['a'], weight: { lb: null }, notes: '' });
    s.saveDay(day({ meals: [meal('a')] }));                                    // stale copy
    expect(s.loadDays()[0]!.meals).toEqual([]);
  });
  it('foods: saving never deletes, deleteFood does and survives a stale save, adding the key again brings it back', () => {
    const s = localStore(memoryBackend());
    s.saveFoods({ foods: [food('a'), food('b')], composites: [] });
    s.saveFoods({ foods: [food('a', 2)], composites: [] });                  // stale: no 'b'
    expect(s.loadFoods().foods.map((f) => f.key)).toEqual(['a', 'b']);
    const old = s.loadFoods().foods;
    s.deleteFood('b');
    s.saveFoods({ foods: old, composites: [] });                             // an old copy, rev kept
    expect(s.loadFoods().foods.map((f) => f.key)).toEqual(['a']);
    s.saveFoods({ foods: [food('b', 7)], composites: [] });                  // a new food with that key
    expect(s.loadFoods().foods.map((f) => f.key)).toEqual(['a', 'b']);
  });
  it('targets get a rev that rises only when they change', () => {
    const s = localStore(memoryBackend());
    const t = { cal: 1, protein: 1, carb: 1, fat: 1, sugarMax: 1, fiberMin: 1 };
    s.saveTargets(t); s.saveTargets(t); s.saveTargets({ ...t, cal: 2 });
    expect((s.loadTargets() as { rev?: number }).rev).toBe(1);
  });
});
