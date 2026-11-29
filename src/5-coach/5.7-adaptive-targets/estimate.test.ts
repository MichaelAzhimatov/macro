// 5.7 adaptive-targets — tests: real energy use from intake and the weight trend
import { describe, expect, it } from 'vitest';
import { estimateExpenditure } from './estimate';
import { log } from './fixtures';

const today = '2026-03-01';
const N = 29;   // 28 complete days, plus today
const every2 = (start: number, perDay: number) => (i: number) => (i % 2 === 0 ? start + perDay * i : null);
const steady = every2(180, 0);

describe('estimateExpenditure', () => {
  it('steady weight: energy use is the average intake, over 28 days by default', () => {
    const e = estimateExpenditure(log(today, N, () => 2500, steady), today);
    expect(e.kcal).toBe(2500);
    expect(e.lbPerWeek).toBe(0);
    expect(e.days).toBe(28);
    expect(e.weighIns).toBe(15);
    expect(e.confidence).toBe('good');
  });
  it('losing weight: uses more than eaten (3,500 kcal a lb, approximately), from the least-squares slope', () => {
    const e = estimateExpenditure(log(today, N, () => 2200, every2(181, -1 / 14)), today);   // 0.5 lb a week
    expect(e.lbPerWeek).toBeCloseTo(-0.5, 2);
    expect(e.kcal).toBe(2450);
    expect(e.lines.join(' ')).toMatch(/approximation/);
  });
  it('one odd weigh-in barely moves the slope', () => {
    const e = estimateExpenditure(log(today, N, () => 2500, (i) => (i % 2 ? null : i === 26 ? 183 : 180)), today);
    expect(Math.abs(e.lbPerWeek!)).toBeLessThan(0.5);
  });
  it('gaining weight: uses less than eaten', () => {
    const e = estimateExpenditure(log(today, N, () => 3000, every2(170, 1 / 14)), today);
    expect(e.kcal).toBe(2750);
  });
  it('skips gaps: only logged days count', () => {
    const e = estimateExpenditure(log(today, N, (i) => (i % 4 === 0 ? null : 2400), steady), today);
    expect(e.days).toBe(21);
    expect(e.kcal).toBe(2400);
    expect(e.confidence).toBe('low');
  });
  it('leaves out half-logged and huge days, and says how many', () => {
    const e = estimateExpenditure(log(today, N, (i) => (i < 3 ? 900 : i === 10 ? 20000 : 2500), steady), today);
    expect(e.leftOut).toBe(4);
    expect(e.kcal).toBe(2500);
    expect(e.lines).toContain('4 days left out — they look only partly logged or mis-logged.');
  });
  it('always leaves out today, which is not finished', () => {
    const e = estimateExpenditure(log(today, N, (i) => (i === N - 1 ? 600 : 2500), steady), today);
    expect(e.days).toBe(28);
    expect(e.leftOut).toBe(0);
    expect(e.kcal).toBe(2500);
  });
  it('needs 14 logged days and 5 weigh-ins spread over 10 days', () => {
    const few = estimateExpenditure(log(today, 11, () => 2500, steady), today);
    expect(few.kcal).toBeNull();
    expect(few.confidence).toBe('not enough data');
    expect(few.lines).toEqual(['Not enough data yet: 10 days, 6 weigh-ins.']);
    expect(estimateExpenditure(log(today, N, () => 2500, (i) => (i % 10 === 0 ? 180 : null)), today).kcal).toBeNull();
    expect(estimateExpenditure(log(today, N, () => 2500, (i) => (i >= 20 ? 180 : null)), today).kcal).toBeNull();   // 9 weigh-ins over 8 days
  });
  it('ignores days outside the window', () => {
    const old = log('2026-01-01', 30, () => 5000, () => 150);
    expect(estimateExpenditure([...old, ...log(today, N, () => 2500, steady)], today).kcal).toBe(2500);
  });
  it('flags weight that moved more than 1 % across the window', () => {
    const e = estimateExpenditure(log(today, N, () => 2500, (i) => (i % 2 ? null : i < 14 ? 180 : 176)), today);
    expect(e.noisy).toBe(true);
    expect(e.lines).toContain('Weight moved a lot in 4 weeks — the estimate may be off (water, salt, a new routine).');
  });
});
