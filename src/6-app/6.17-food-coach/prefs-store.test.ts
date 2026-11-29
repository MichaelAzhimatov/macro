// 6.17 food-coach — tests: the stored food preferences row
import { describe, expect, it } from 'vitest';
import { localStore, memoryBackend } from '../../0-core/0.2-storage-sync/index';
import { DEFAULT_PREFS, loadFoodPrefs, parseList, saveFoodPrefs } from './prefs-store';

describe('food prefs', () => {
  it('defaults to 4 meals and no lists, then keeps what was saved', () => {
    const store = localStore(memoryBackend());
    expect(loadFoodPrefs(store)).toEqual(DEFAULT_PREFS);
    const p = { ...DEFAULT_PREFS, meals: 3 as const, allergies: ['made-up nut'], lastCheckIn: '2026-03-01' };
    saveFoodPrefs(store, p);
    expect(loadFoodPrefs(store)).toEqual(p);
  });
  it('falls back to the defaults for a bad row', () => {
    const backend = memoryBackend();
    backend.setItem('macro.v1.foodPrefs', JSON.stringify([{ id: 'food-prefs', meals: 9, allergies: 'x', avoid: [] }]));
    expect(loadFoodPrefs(localStore(backend))).toEqual(DEFAULT_PREFS);
  });
  it('reads a typed list: commas, semicolons or lines; trimmed, lower case, no repeats', () => {
    expect(parseList(' Peanuts, shellfish;\nPEANUTS ,, ')).toEqual(['peanuts', 'shellfish']);
    expect(parseList('')).toEqual([]);
  });
});
