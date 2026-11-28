// 3.1 weight-trend — tests
import { describe, expect, it } from 'vitest';
import { emptyDay, type Day } from '../../0-core/0.1-data-model/index';
import { enoughReadings, weightTrend } from './index';

const d = (date: string, lb: number | null): Day => ({ ...emptyDay(date), weight: { lb, at: null } });
const iso = (i: number) => new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
const run = (from: number, to: number, lb: (i: number) => number | null) =>
  Array.from({ length: to - from + 1 }, (_, k) => d(iso(from + k), lb(from + k)));

describe('3.1 weightTrend', () => {
  it('means the window and the window before it, rounded to 1 decimal', () => {
    const days = [...run(0, 6, () => 180), ...run(7, 13, () => 179.04)];
    const t = weightTrend(days, 7);
    expect(t).toMatchObject({ mean: 179, count: 7, previousMean: 180, previousCount: 7, change: -1 });
    expect(t.readings).toHaveLength(7);
    expect(t.readings[0]).toEqual({ date: iso(7), lb: 179.04 });
  });

  it('skips days without a weigh-in instead of counting zero', () => {
    const t = weightTrend(run(0, 6, (i) => (i % 2 ? null : 180)), 7);
    expect(t).toMatchObject({ mean: 180, count: 4 });
  });

  it('handles gaps in the dates: windows are by date, not by entry', () => {
    // entries on days 0, 1, 10, 12; window 7 ending day 12 = days 6..12, previous = days 0..5
    const days = [d(iso(0), 190), d(iso(1), 190), d(iso(10), 180), d(iso(12), 181)];
    const t = weightTrend(days, 7);
    expect(t).toMatchObject({ mean: 180.5, count: 2, previousMean: 190, previousCount: 2, change: -9.5 });
    expect(weightTrend(days, 7, iso(8))).toMatchObject({ mean: null, count: 0, previousMean: 190, previousCount: 2 });
  });

  it('accepts an explicit today, and ignores later days', () => {
    const t = weightTrend(run(0, 20, () => 180), 7, iso(6));
    expect(t.count).toBe(7);
    expect(t.previousCount).toBe(0);
  });

  it('is empty and null for no readings', () => {
    expect(weightTrend([], 14)).toEqual({ readings: [], mean: null, count: 0, previousMean: null, previousCount: 0, change: null });
  });

  it('ignores malformed weights', () => {
    const t = weightTrend([d(iso(0), 'x' as unknown as number), d(iso(1), 0), d(iso(2), 150)], 14);
    expect(t.count).toBe(1);
  });
});

describe('3.1 input hardening', () => {
  it('defaults today to the latest date, not the last array element', () => {
    const t = weightTrend([d(iso(5), 181), d(iso(9), 180), d(iso(2), 190)], 3);
    expect(t.readings).toEqual([{ date: iso(9), lb: 180 }]);
  });

  it('computes change from unrounded means', () => {
    const t = weightTrend([d(iso(0), 180.04), d(iso(1), 179.96)], 1);
    expect(t).toMatchObject({ mean: 180, previousMean: 180, change: -0.1 });
  });

  it('skips impossible dates and non-finite weights', () => {
    const t = weightTrend([d('2026-02-30', 150), d(iso(0), Infinity), d(iso(1), 180)], 14);
    expect(t.count).toBe(1);
    expect(t.readings).toEqual([{ date: iso(1), lb: 180 }]);
  });

  it('counts a duplicated date once, the later entry winning', () => {
    const t = weightTrend([d(iso(0), 190), d(iso(0), 180)], 14);
    expect(t).toMatchObject({ count: 1, mean: 180 });
  });
});

describe('3.1 enoughReadings', () => {
  it('needs at least min readings in the window', () => {
    const t = weightTrend(run(0, 13, (i) => (i < 2 ? null : 180)), 14);
    expect(enoughReadings(t, 12)).toBe(true);
    expect(enoughReadings(t, 13)).toBe(false);
  });
});
