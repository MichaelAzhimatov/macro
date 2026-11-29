// 5.7 adaptive-targets — tests: real energy use from intake and the weight trend
import { describe, expect, it } from 'vitest';
import { estimateExpenditure } from './estimate';
import { log } from './fixtures';

const today = '2026-03-01';
const every2 = (start: number, perDay: number) => (i: number) => (i % 2 === 0 ? start + perDay * i : null);

describe('estimateExpenditure', () => {
  it('steady weight: energy use is the average intake', () => {
    const e = estimateExpenditure(log(today, 21, () => 2500, every2(180, 0)), today);
    expect(e.kcal).toBe(2500);
    expect(e.lbPerWeek).toBe(0);
    expect(e.days).toBe(21);
    expect(e.weighIns).toBe(11);
    expect(e.confidence).toBe('good');
  });
  it('losing weight: uses more than eaten (3,500 kcal a lb, approximately)', () => {
    const e = estimateExpenditure(log(today, 21, () => 2200, every2(181, -1 / 14)), today);   // 0.5 lb a week
    expect(e.lbPerWeek).toBeCloseTo(-0.5, 1);
    expect(e.kcal).toBeGreaterThan(2400);
    expect(e.kcal).toBeLessThan(2500);
    expect(e.lines.join(' ')).toMatch(/approximation/);
  });
  it('gaining weight: uses less than eaten', () => {
    const e = estimateExpenditure(log(today, 21, () => 3000, every2(170, 1 / 14)), today);
    expect(e.kcal).toBeLessThan(2800);
  });
  it('skips gaps: only logged days count', () => {
    const e = estimateExpenditure(log(today, 21, (i) => (i % 5 === 0 ? null : 2400), every2(180, 0)), today);
    expect(e.days).toBe(16);
    expect(e.kcal).toBe(2400);
    expect(e.confidence).toBe('low');
  });
  it('leaves out days that look only partly logged, and says how many', () => {
    const e = estimateExpenditure(log(today, 21, (i) => (i < 3 ? 900 : 2500), every2(180, 0)), today);
    expect(e.leftOut).toBe(3);
    expect(e.kcal).toBe(2500);
    expect(e.lines).toContain('3 days left out — they look only partly logged.');
  });
  it('needs 14 logged days and 5 weigh-ins', () => {
    const few = estimateExpenditure(log(today, 10, () => 2500, every2(180, 0)), today);
    expect(few.kcal).toBeNull();
    expect(few.confidence).toBe('not enough data');
    expect(few.lines).toEqual(['Not enough data yet: 10 days, 5 weigh-ins.']);
    expect(estimateExpenditure(log(today, 21, () => 2500, (i) => (i % 7 === 0 ? 180 : null)), today).kcal).toBeNull();
  });
  it('ignores days outside the window and after today', () => {
    const old = log('2026-01-01', 30, () => 5000, () => 150);
    expect(estimateExpenditure([...old, ...log(today, 21, () => 2500, every2(180, 0))], today).kcal).toBe(2500);
  });
  it('warns when weight moved more than 1 % between the halves', () => {
    const e = estimateExpenditure(log(today, 21, () => 2500, (i) => (i % 2 ? null : i < 10 ? 180 : 177)), today);
    expect(e.noisy).toBe(true);
    expect(e.lines).toContain('Weight moved a lot in 3 weeks — the estimate may be off (water, salt, a new routine).');
  });
});
