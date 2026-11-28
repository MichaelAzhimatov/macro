// 0.2 storage-sync — foods are the same food when their keys match after trim, lower case and collapsed spaces
import { describe, it, expect } from 'vitest';
import { localStore, memoryBackend } from './index';
import { mergeFoods, normKey } from './merge';
import { ZERO } from '../0.1-data-model';

const food = (key: string, cal = 1, rev = 0) => ({ key, per: 'g' as const, macros: { ...ZERO, cal }, source: 'label' as const, rev });

describe('normKey', () => {
  it('trims, lower-cases and collapses spaces, like the food table does', () => {
    expect(normKey('  Greek   Yogurt ')).toBe('greek yogurt');
  });
});

describe('foods merge by the normalised key', () => {
  it('two spellings are one food; the higher rev wins, with its own spelling', () => {
    const m = mergeFoods({ foods: [food('Greek  Yogurt', 1, 0)], composites: [] }, { foods: [food('greek yogurt', 5, 2)], composites: [] });
    expect(m.foods).toEqual([food('greek yogurt', 5, 2)]);
  });
  it('a delete covers every spelling', () => {
    const del = { 'f:greek yogurt': 1_000_000 };
    expect(mergeFoods({ foods: [food('GREEK YOGURT')], composites: [] }, { foods: [], composites: [], deleted: del }).foods).toEqual([]);
    expect(mergeFoods({ foods: [], composites: [], deleted: { 'f:Greek  Yogurt': 1_000_000 } }, { foods: [food('greek yogurt')], composites: [] }).foods).toEqual([]);
  });
  it('the store: deleteFood with another spelling deletes it, and a stale copy in a third spelling stays deleted', () => {
    const s = localStore(memoryBackend());
    s.saveFoods({ foods: [food('greek yogurt')], composites: [] });
    const stale = s.loadFoods().foods;
    s.deleteFood(' Greek Yogurt');
    s.saveFoods({ foods: stale.map((f) => ({ ...f, key: 'GREEK  YOGURT' })), composites: [] });
    expect(s.loadFoods().foods).toEqual([]);
  });
  it('saving a food under another spelling edits it instead of adding a second one', () => {
    const s = localStore(memoryBackend());
    s.saveFoods({ foods: [food('greek yogurt', 1)], composites: [] });
    s.saveFoods({ foods: [food('Greek Yogurt', 9)], composites: [] });
    const foods = s.loadFoods().foods;
    expect(foods).toHaveLength(1);
    expect(foods[0]).toMatchObject({ rev: 1, macros: { cal: 9 } });
  });
});
