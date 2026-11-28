// 4.5 nutrients — tests: the key tables line up, and the reference lookup picks the right band
import { describe, expect, it } from 'vitest';
import { MICRO_KEYS } from '../../0-core/0.1-data-model/index';
import { DRI, FDC_COLUMNS, HELPER_COLUMNS, MICROS, reference } from './index';

describe('4.5 tables', () => {
  it('every tracked nutrient has a label, a reference entry and a USDA column', () => {
    const cols = new Set(Object.values(FDC_COLUMNS));
    for (const k of MICRO_KEYS) {
      expect(MICROS[k].label).toBeTruthy();
      expect(DRI[k].bands.length).toBeGreaterThan(0);
      expect(cols.has(k) || (k === 'omega3' && cols.has('omega3_epa'))).toBe(true);
    }
    for (const h of HELPER_COLUMNS) expect(cols.has(h)).toBe(true);
    expect(new Set(Object.values(FDC_COLUMNS)).size).toBe(Object.keys(FDC_COLUMNS).length);   // no column twice
  });

  it('bands cover every adult age without gaps or overlaps, for both sexes', () => {
    for (const k of MICRO_KEYS) {
      for (const sex of ['male', 'female'] as const) {
        for (let age = 19; age <= 100; age++) {
          const hits = DRI[k].bands.filter((b) => (b.sex === 'any' || b.sex === sex) && age >= b.from && age <= b.to);
          expect(hits, `${k} ${sex} ${age}`).toHaveLength(1);
        }
      }
    }
  });
});

describe('4.5 reference', () => {
  it('picks the value by sex and age band', () => {
    expect(reference('iron', 'female', 30)).toMatchObject({ value: 18, ul: 45 });
    expect(reference('iron', 'female', 51)).toMatchObject({ value: 8 });
    expect(reference('iron', 'male', 30)!.value).toBe(8);
    expect(reference('calcium', 'male', 70)).toMatchObject({ value: 1000, ul: 2000 });
    expect(reference('calcium', 'male', 71)!.value).toBe(1200);
    expect(reference('magnesium', 'male', 30)!.value).toBe(400);
    expect(reference('magnesium', 'male', 31)!.value).toBe(420);
    expect(reference('vitD', 'female', 70)!.value).toBe(15);
    expect(reference('vitD', 'female', 71)!.value).toBe(20);
    expect(reference('vitA', 'male', 40)!.value).toBe(900);
    expect(reference('potassium', 'female', 40)).toMatchObject({ value: 2600, type: 'AI' });
  });
  it('says how a limit applies: sodium has one but low does not matter; supplement-only limits are not applied to food', () => {
    expect(reference('sodium', 'male', 40)).toMatchObject({ value: 1500, ul: 2300, lowMatters: false, ulFromFood: true });
    for (const age of [19, 40, 51, 60, 70, 71, 90]) expect(reference('sodium', 'female', age)).toMatchObject({ value: 1500, ul: 2300 });   // 2019 DRI: one adequate intake for all adults
    expect(reference('magnesium', 'male', 40)).toMatchObject({ ul: 350, ulFromFood: false });
    expect(reference('b12', 'male', 40)!.ul).toBeUndefined();
  });
  it('has no reference under 19', () => {
    expect(reference('iron', 'female', 18)).toBeNull();
  });
});
