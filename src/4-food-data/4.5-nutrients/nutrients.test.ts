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

  it('every age from 14 up, in half-year steps, finds exactly one band, for both sexes', () => {
    for (const k of MICRO_KEYS) {
      for (const sex of ['male', 'female'] as const) {
        for (let age = 14; age <= 100; age += 0.5) {
          const r = reference(k, sex, age);
          expect(r, `${k} ${sex} ${age}`).not.toBeNull();
        }
        expect(reference(k, sex, 13.5)).toBeNull();
      }
    }
  });

  it('bands start in order, once per age, and AI rows have no EAR', () => {
    for (const k of MICRO_KEYS) {
      for (const sex of ['male', 'female'] as const) {
        const froms = DRI[k].bands.filter((b) => b.sex === 'any' || b.sex === sex).map((b) => b.from);
        expect(froms, k).toEqual([...froms].sort((a, b) => a - b));
        expect(new Set(froms).size, k).toBe(froms.length);
      }
      if (DRI[k].type === 'AI') expect(DRI[k].bands.every((b) => b.ear === undefined), k).toBe(true);
      else expect(DRI[k].bands.every((b) => b.ear !== undefined && b.ear < b.value), k).toBe(true);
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
  it('treats a fractional age by the band it has reached: 50.5 is still 19-50, 18 is the teen band', () => {
    expect(reference('iron', 'female', 50.5)).toMatchObject({ value: 18, ear: 8.1 });
    expect(reference('iron', 'female', 51)).toMatchObject({ value: 8, ear: 5 });
    expect(reference('iron', 'female', 18)).toMatchObject({ value: 15, ear: 7.9, ul: 45 });
    expect(reference('iron', 'female', 19)).toMatchObject({ value: 18 });
    expect(reference('calcium', 'male', 18)).toMatchObject({ value: 1300, ear: 1100, ul: 3000 });
    expect(reference('vitK', 'male', 18)).toEqual(expect.objectContaining({ value: 75, type: 'AI' }));
  });
  it('carries the EAR: adults and teens', () => {
    expect(reference('vitA', 'male', 30)).toMatchObject({ value: 900, ear: 625 });
    expect(reference('vitA', 'female', 16)).toMatchObject({ value: 700, ear: 485, ul: 2800 });
    expect(reference('zinc', 'male', 40)).toMatchObject({ value: 11, ear: 9.4, ul: 40 });
    expect(reference('magnesium', 'female', 40)).toMatchObject({ value: 320, ear: 265 });
    expect(reference('b12', 'male', 40)).toMatchObject({ value: 2.4, ear: 2 });
    expect(reference('vitD', 'male', 80)).toMatchObject({ value: 20, ear: 10 });
    expect(reference('potassium', 'male', 40)!.ear).toBeUndefined();
  });
  it('says how a limit applies: sodium has one but low does not matter; supplement-only limits are not applied to food', () => {
    expect(reference('sodium', 'male', 40)).toMatchObject({ value: 1500, ul: 2300, lowMatters: false, ulFromFood: true, limitName: 'CDRR' });
    for (const age of [14, 19, 40, 51, 60, 70, 71, 90]) expect(reference('sodium', 'female', age)).toMatchObject({ value: 1500, ul: 2300 });   // 2019 DRI: one adequate intake for all adults
    expect(reference('magnesium', 'male', 40)).toMatchObject({ ul: 350, ulFromFood: false });
    expect(reference('b12', 'male', 40)!.ul).toBeUndefined();
  });
  it('explains the folate fallback on its note', () => {
    expect(reference('folate', 'male', 30)!.note).toMatch(/Total folate is used when DFE is not reported.*1\.7×/);
  });
  it('has no reference under 14', () => {
    expect(reference('iron', 'female', 13)).toBeNull();
  });
});
