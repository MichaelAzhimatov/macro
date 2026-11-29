// 5.7 adaptive-targets — tests: the weekly calorie change for the goal, capped, with floors kept
import { describe, expect, it } from 'vitest';
import { REFUSE_LOSE, type Intake } from '../5.2-intake';
import { weeklyAdjustment } from './adjust';
import type { Estimate } from './estimate';

const est = (kcal: number): Estimate => ({ kcal, intake: kcal, lbPerWeek: 0, days: 21, weighIns: 11, leftOut: 0, confidence: 'good', noisy: false, lines: [] });
const targets = { cal: 2500, protein: 160, carb: 270, fat: 75, sugarMax: 60, fiberMin: 35 };
const who = (o: Partial<Intake> = {}): Intake => ({ weightKg: 82, heightCm: 180, ageYears: 35, sex: 'male', activity: 'moderate', goal: 'lose', rate: 0.25, ...o });

describe('weeklyAdjustment', () => {
  it('aims at energy use plus the goal rate, in words', () => {
    const a = weeklyAdjustment(est(2750), targets, who());
    expect(a.targets!.cal).toBe(2480);   // 2750 − 0.25 kg × 1100 = 2475 → 2480
    expect(a.reason).toBe('You used ~2,750 kcal a day over 21 days (an approximation); to lose 0.6 lb a week: 2,480.');
  });
  it('caps the change at 150 kcal a week', () => {
    const a = weeklyAdjustment(est(3400), targets, who({ goal: 'maintain' }));
    expect(a.targets!.cal).toBe(2650);
    expect(a.change).toBe(150);
    expect(a.reason).toMatch(/to keep your weight: 3,400 — this week 2,650 \(changes are capped at 150 kcal a week\)\./);
    expect(weeklyAdjustment(est(1900), targets, who({ goal: 'gain' })).targets!.cal).toBe(2350);
  });
  it('keeps protein and fat; carbs take the difference', () => {
    const a = weeklyAdjustment(est(3400), targets, who({ goal: 'maintain' }));
    expect(a.targets).toMatchObject({ protein: 160, fat: 75, carb: 308, sugarMax: 60, fiberMin: 35 });
  });
  it('never goes under the calorie floor', () => {
    const low = { ...targets, cal: 1550, carb: 130 };
    expect(weeklyAdjustment(est(1600), low, who({ goal: 'gain' })).targets!.cal).toBeGreaterThanOrEqual(1500);
    const f = weeklyAdjustment(est(1650), low, who({ goal: 'maintain', sex: 'male' }));
    expect(f.targets!.cal).toBe(1650);
  });
  it('says when the floor raised the aim', () => {
    const low = { ...targets, cal: 1600, carb: 150 };
    const a = weeklyAdjustment(est(1650), low, who({ sex: 'male', rate: 0.5 }));
    expect(a.targets!.cal).toBe(1500);
    expect(a.reason).toMatch(/: 1,500 — at the 1,500 minimum you'd lose about 0\.3 lb a week\./);
  });
  it('holds the target in a noisy week', () => {
    const a = weeklyAdjustment({ ...est(2750), noisy: true }, targets, who());
    expect(a).toEqual({ targets, change: 0, reason: 'Weight moved a lot — holding your target this week.' });
  });
  it('refuses a lose goal with no safe room above the floor', () => {
    const a = weeklyAdjustment(est(1550), targets, who());
    expect(a.targets).toBeNull();
    expect(a.error).toBe(REFUSE_LOSE);
  });
  it('makes no change without enough data', () => {
    const none: Estimate = { ...est(0), kcal: null, confidence: 'not enough data', lines: ['Not enough data yet: 10 days, 5 weigh-ins.'] };
    expect(weeklyAdjustment(none, targets, who())).toEqual({ targets: null, change: 0, reason: 'Not enough data yet: 10 days, 5 weigh-ins.' });
  });
});
