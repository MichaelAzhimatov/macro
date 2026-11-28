// 1.4 guardrails — tests
import { describe, expect, it } from 'vitest';
import { emptyDay, type Day, type Targets } from '../../0-core/0.1-data-model/index';
import { guardrails } from './index';

const T: Targets = { cal: 2000, protein: 100, carb: 200, fat: 70, sugarMax: 40, fiberMin: 30 };
const OK = { cal: 2000, protein: 100, carb: 200, fat: 70, sugar: 40, fiber: 30 };
const iso = (i: number) => new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
const TODAY = iso(10);
const day = (i: number, o: Partial<typeof OK> = {}): Day => ({
  ...emptyDay(iso(i)),
  meals: [{ at: null, name: 'x', q: 100, ...OK, ...o }],
});
/** Complete days for dates 0..9 (the 10 days before TODAY). */
const run = (o: Partial<typeof OK> = {}, from = 0, to = 9) => Array.from({ length: to - from + 1 }, (_, k) => day(from + k, o));
const g = (days: Day[]) => guardrails(days, T, TODAY);

describe('1.4 guardrails', () => {
  it('returns [] when nothing is off, or there is no history', () => {
    expect(g(run())).toEqual([]);
    expect(g([])).toEqual([]);
  });

  it('protein uses yesterday, at 90% of target', () => {
    expect(g([...run({}, 0, 8), day(9, { protein: 89 })])).toEqual([
      { nutrient: 'protein', window: 1, direction: 'low', value: 89, limit: 90, days: 1 },
    ]);
  });

  it('a stale low-protein day does not flag when yesterday was not logged', () => {
    expect(g([...run({}, 0, 7), day(8, { protein: 10 })])).toEqual([]);
  });

  it('never flags on today: a half-eaten day raises no alarm', () => {
    expect(g([...run(), day(10, { protein: 1, cal: 1, carb: 1, fat: 500, sugar: 500, fiber: 0 })])).toEqual([]);
  });

  it('a value exactly at a limit does not flag', () => {
    expect(g([...run({}, 0, 8), day(9, { protein: 90 })])).toEqual([]);
    expect(g(run({ sugar: 40, cal: 2140 }))).toEqual([]);
  });

  it('a missed logging day (no meals, or no entry) is skipped, not counted as 0', () => {
    const empty = emptyDay(iso(7));
    const days = [...run({}, 0, 6), empty, day(8), day(9)];
    expect(g(days)).toEqual([]);
    expect(g([...run({}, 0, 6), day(8), day(9)])).toEqual([]);
  });

  it('reports fewer days when history is short', () => {
    const f = g([day(7, { carb: 100 }), day(8, { carb: 100 }), day(9, { carb: 100 })]);
    expect(f).toEqual([{ nutrient: 'carb', window: 3, direction: 'low', value: 100, limit: 170, days: 3 }]);
    const short = g([day(8, { carb: 100 }), day(9, { carb: 100 })]);
    expect(short[0]).toMatchObject({ nutrient: 'carb', days: 2 });
  });

  it('windows are calendar days before today, so older days fall out', () => {
    // dates 0..2 are outside the 7-day window (3..9); only the in-window days matter
    const days = [...run({ fat: 500 }, 0, 2), ...run({}, 3, 9)];
    expect(g(days)).toEqual([]);
  });

  it('flags fat high and cal low on 7-day averages, limits from targets', () => {
    expect(g(run({ fat: 90 }))).toEqual([{ nutrient: 'fat', window: 7, direction: 'high', value: 90, limit: 80.5, days: 7 }]);
    expect(g(run({ cal: 1800 }))).toEqual([{ nutrient: 'cal', window: 7, direction: 'low', value: 1800, limit: 1900, days: 7 }]);
  });

  it('flags cal high and sugar high, in table order', () => {
    expect(g(run({ cal: 2200, sugar: 50 })).map((x) => [x.nutrient, x.direction, x.limit])).toEqual([
      ['cal', 'high', 2140],
      ['sugar', 'high', 40],
    ]);
  });

  it('returns every breach, no cap', () => {
    const f = g(run({ cal: 1000, protein: 10, carb: 10, fiber: 1 }));
    expect(f.map((x) => x.nutrient).sort()).toEqual(['cal', 'carb', 'fiber', 'protein']);
  });

  it('a day whose meals are all null is not complete', () => {
    const hollow = { ...emptyDay(iso(9)), meals: [null] as never };
    expect(g([...run({}, 0, 8), hollow])).toEqual([]);
    expect(g(run({ cal: 1000 }, 0, 8).concat(hollow))[0]).toMatchObject({ nutrient: 'cal', days: 6 });
  });

  it('counts a duplicated date once, the later entry winning', () => {
    const f = g([...run({}, 0, 8), day(9, { protein: 10 }), day(9)]);
    expect(f).toEqual([]);
    expect(g([...run({}, 0, 8), day(9), day(9, { protein: 10 })])[0]).toMatchObject({ nutrient: 'protein', days: 1 });
  });

  it('throws a clear error for an invalid today', () => {
    expect(() => guardrails(run(), T, '2026-02-30')).toThrow(/today/);
    expect(() => guardrails(run(), T, 'nope')).toThrow(/today/);
  });
});
