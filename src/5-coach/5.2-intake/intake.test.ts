// 5.2 intake — tests with invented profiles; expected numbers worked out by hand
import { describe, it, expect } from 'vitest';
import { startingTargets, validateIntake, lbToKg, inToCm } from './index';
import type { Intake } from './index';

const male: Intake = { weightKg: 80, heightCm: 180, ageYears: 30, sex: 'male', activity: 'moderate', goal: 'lose' };
const female: Intake = { weightKg: 60, heightCm: 165, ageYears: 25, sex: 'female', activity: 'sedentary', goal: 'maintain' };

describe('startingTargets', () => {
  it('male, moderate, lose at the default 0.5 kg/week', () => {
    // BMR 1780, x1.55 = 2759, -550 = 2209 -> 2210; protein 2.2*80; fat 27%
    const { targets, explain } = startingTargets(male);
    expect(targets).toEqual({ cal: 2210, protein: 176, fat: 66, carb: 228, fiberMin: 31, sugarMax: 55 });
    expect(explain.join('\n')).toContain('Mifflin-St Jeor');
    expect(explain.join('\n')).toContain('1780');
    expect(explain.every((l) => l.length > 10)).toBe(true);
  });
  it('female, sedentary, maintain', () => {
    expect(startingTargets(female).targets).toEqual({ cal: 1610, protein: 108, fat: 48, carb: 187, fiberMin: 23, sugarMax: 40 });
  });
  it('gain adds calories and uses its own default rate', () => {
    const base = startingTargets({ ...male, goal: 'maintain' }).targets.cal;
    // 0.25 kg/week * 7700 / 7 = 275
    expect(startingTargets({ ...male, goal: 'gain' }).targets.cal).toBe(Math.round((2759 + 275) / 10) * 10);
    expect(base).toBe(2760);
  });
  it('an explicit rate overrides the default', () => {
    expect(startingTargets({ ...male, rate: 0.25 }).targets.cal).toBe(Math.round((2759 - 275) / 10) * 10);
  });
  it('every activity level uses its factor', () => {
    const f = { sedentary: 1.2, light: 1.375, moderate: 1.55, very: 1.725, extra: 1.9 } as const;
    for (const [a, k] of Object.entries(f)) {
      const cal = startingTargets({ ...male, goal: 'maintain', activity: a as Intake['activity'] }).targets.cal;
      expect(cal).toBe(Math.round((1780 * k) / 10) * 10);
    }
  });
  it('clamps below the calorie floor and says so', () => {
    const r = startingTargets({ weightKg: 45, heightCm: 150, ageYears: 60, sex: 'female', activity: 'sedentary', goal: 'lose', rate: 0.25 });
    expect(r.targets.cal).toBe(1200);
    expect(r.explain.join('\n')).toMatch(/1200/);
    expect(r.explain.join('\n')).toMatch(/minimum|floor/i);
    expect(startingTargets({ weightKg: 120, heightCm: 150, ageYears: 90, sex: 'male', activity: 'sedentary', goal: 'lose' }).targets.cal).toBe(1500);
  });
  it('clamps carbs at 0 when protein and the fat floor exceed calories, and says so', () => {
    const r = startingTargets({ weightKg: 120, heightCm: 150, ageYears: 90, sex: 'male', activity: 'sedentary', goal: 'lose' });
    expect(r.targets.carb).toBe(0);
    expect(r.targets.fat).toBe(72); // 0.6 g/kg floor beats 27%
    expect(r.explain.join('\n')).toMatch(/carbs.*0/i);
  });
});

describe('converters', () => {
  it('pounds and inches', () => {
    expect(lbToKg(176)).toBeCloseTo(79.83, 2);
    expect(inToCm(70)).toBeCloseTo(177.8, 1);
  });
});

describe('validateIntake', () => {
  it('accepts a good intake and passes rate through', () => {
    const r = validateIntake({ ...male, rate: 0.4 });
    expect(r.errors).toEqual([]);
    expect(r.intake).toEqual({ ...male, rate: 0.4 });
  });
  it.each([
    ['age 15', { ageYears: 15 }], ['age 91', { ageYears: 91 }],
    ['weight 29', { weightKg: 29 }], ['weight 301', { weightKg: 301 }],
    ['height 119', { heightCm: 119 }], ['height 231', { heightCm: 231 }],
    ['text weight', { weightKg: 'heavy' }], ['bad sex', { sex: 'x' }], ['bad activity', { activity: 'lots' }],
    ['bad goal', { goal: 'bulk' }], ['negative rate', { rate: -1 }], ['rate above 1', { rate: 1.5 }],
    ['lose faster than 1% of body weight', { rate: 0.9 }],
  ])('rejects %s with an error', (_n, over) => {
    const r = validateIntake({ ...male, ...over });
    expect(r.intake).toBeNull();
    expect(r.errors.length).toBeGreaterThan(0);
  });
  it('the default lose rate is also held to 1% of body weight', () => {
    expect(validateIntake({ ...male, weightKg: 40 }).intake).toBeNull();
    expect(validateIntake({ ...male, weightKg: 40, rate: 0.3 }).errors).toEqual([]);
  });
  it('reports every problem at once and never throws', () => {
    expect(validateIntake({ ...male, ageYears: 5, weightKg: 1 }).errors).toHaveLength(2);
    expect(validateIntake(null).intake).toBeNull();
    expect(validateIntake('x').errors).toHaveLength(1);
  });
});
