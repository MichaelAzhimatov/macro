// 1.4 guardrails — tests
import { describe, expect, it } from 'vitest';
import { emptyDay, type Day, type Targets } from '../../0-core/0.1-data-model/index';
import { guardrails } from './index';

const T: Targets = { cal: 2000, protein: 100, carb: 200, fat: 70, sugarMax: 40, fiberMin: 30 };
const OK = { cal: 2000, protein: 100, carb: 200, fat: 70, sugar: 40, fiber: 30 };
const day = (i: number, o: Partial<typeof OK> = {}): Day => ({
  ...emptyDay(`2026-01-${String(i + 1).padStart(2, '0')}`),
  meals: [{ at: null, name: 'x', q: 100, ...OK, ...o }],
});
const run = (n: number, o: Partial<typeof OK> = {}) => Array.from({ length: n }, (_, i) => day(i, o));

describe('1.4 guardrails', () => {
  it('returns [] when nothing is off', () => {
    expect(guardrails(run(9), T)).toEqual([]);
    expect(guardrails([], T)).toEqual([]);
  });

  it('flags protein using today alone, at 90% of target', () => {
    expect(guardrails([...run(8), day(8, { protein: 89 })], T)).toEqual([
      { nutrient: 'protein', window: 1, direction: 'low', value: 89, limit: 90, days: 1 },
    ]);
    expect(guardrails([...run(8), day(8, { protein: 90 })], T)).toEqual([]);
  });

  it('multi-day windows exclude today (an unfinished day never alarms)', () => {
    const days = [...run(8), { ...emptyDay('2026-01-09') }]; // today empty: protein flagged, nothing else
    expect(guardrails(days, T).map((f) => f.nutrient)).toEqual(['protein']);
  });

  it('reports fewer days when history is short', () => {
    const f = guardrails([day(0, { carb: 100 }), day(1, { carb: 100 }), day(2)], T);
    expect(f).toEqual([{ nutrient: 'carb', window: 3, direction: 'low', value: 100, limit: 170, days: 2 }]);
  });

  it('uses only the last N complete days', () => {
    const days = [...run(6, { fat: 200 }), ...run(3), day(9)]; // 9 complete days: only the last 7 are averaged
    const f = guardrails(days, T).find((x) => x.nutrient === 'fat');
    expect(f).toMatchObject({ days: 7, window: 7 });
  });

  it('flags cal high and sugar high on 7-day averages, derived from targets', () => {
    const f = guardrails([...run(7, { cal: 2200, sugar: 50 }), day(7)], T);
    expect(f.map((x) => [x.nutrient, x.direction, x.limit])).toEqual([
      ['cal', 'high', 2140],
      ['sugar', 'high', 40],
    ]);
  });

  it('returns every breach, no cap', () => {
    const f = guardrails([...run(7, { cal: 1000, protein: 10, carb: 10, fiber: 1 }), day(7, { protein: 10 })], T);
    expect(f.map((x) => x.nutrient).sort()).toEqual(['cal', 'carb', 'fiber', 'protein']);
  });
});
