// 5.2 intake — tests with invented profiles; expected numbers worked out by hand
import { describe, it, expect } from 'vitest';
import { startingTargets, validateIntake, lbToKg, inToCm, REFUSE_LOSE } from './index';
import type { Intake } from './index';

const male: Intake = { weightKg: 80, heightCm: 180, ageYears: 30, sex: 'male', activity: 'moderate', goal: 'lose' };
const female: Intake = { weightKg: 60, heightCm: 165, ageYears: 25, sex: 'female', activity: 'sedentary', goal: 'maintain' };

const ok = (i: Intake) => {
  const r = startingTargets(i);
  expect(r.errors).toEqual([]);
  return { targets: r.targets!, explain: r.explain };
};

describe('startingTargets', () => {
  it('male, moderate, lose at the default 0.5 kg/week', () => {
    // BMR 1780, x1.55 = 2759, -550 = 2209 -> 2210; protein 2.2*80; fat 27%
    const { targets, explain } = ok(male);
    expect(targets).toEqual({ cal: 2210, protein: 176, fat: 66, carb: 228, fiberMin: 31, sugarMax: 55 });
    expect(explain.join('\n')).toContain('Mifflin-St Jeor');
    expect(explain.join('\n')).toContain('1780');
    expect(explain.every((l) => l.length > 10)).toBe(true);
  });
  it('female, sedentary, maintain', () => {
    expect(ok(female).targets).toEqual({ cal: 1610, protein: 108, fat: 48, carb: 187, fiberMin: 23, sugarMax: 40 });
  });
  it('gain adds calories and uses its own default rate', () => {
    const base = ok({ ...male, goal: 'maintain' }).targets.cal;
    // 0.25 kg/week * 7700 / 7 = 275
    expect(ok({ ...male, goal: 'gain' }).targets.cal).toBe(Math.round((2759 + 275) / 10) * 10);
    expect(base).toBe(2760);
  });
  it('an explicit rate overrides the default', () => {
    expect(ok({ ...male, rate: 0.25 }).targets.cal).toBe(Math.round((2759 - 275) / 10) * 10);
  });
  it('every activity level uses its factor', () => {
    const f = { sedentary: 1.2, light: 1.375, moderate: 1.55, very: 1.725, extra: 1.9 } as const;
    for (const [a, k] of Object.entries(f)) {
      const cal = ok({ ...male, goal: 'maintain', activity: a as Intake['activity'] }).targets.cal;
      expect(cal).toBe(Math.round((1780 * k) / 10) * 10);
    }
  });
  it('clamps maintenance below the calorie floor and says so', () => {
    const r = ok({ weightKg: 45, heightCm: 150, ageYears: 60, sex: 'female', activity: 'sedentary', goal: 'maintain' });
    expect(r.targets.cal).toBe(1200);
    expect(r.explain.join('\n')).toMatch(/1200/);
    expect(r.explain.join('\n')).toMatch(/minimum/i);
  });
  it('lose: when the floor raises calories the explain says the deficit was reduced', () => {
    const r = ok({ weightKg: 120, heightCm: 150, ageYears: 90, sex: 'male', activity: 'sedentary', goal: 'lose' });
    expect(r.targets.cal).toBe(1500);
    expect(r.explain.join('\n')).toMatch(/deficit .*reduced/i);
  });
  it('lose: refuses when the floor is at or above maintenance', () => {
    const r = startingTargets({ weightKg: 45, heightCm: 150, ageYears: 60, sex: 'female', activity: 'sedentary', goal: 'lose' });
    expect(r.targets).toBeNull();
    expect(r.errors).toEqual(["Losing weight through diet alone isn't advisable for this profile — please speak with a doctor."]);
    expect(r.explain).toContain('The 1200 kcal minimum is at or above your 1112 kcal daily burn, so there is no safe room to lose weight.');
  });
  it('lose: refuses when the floor leaves a deficit under 100 kcal a day', () => {
    // BMR 1305 x 1.2 = 1566; the 1500 minimum leaves 66 kcal
    const r = startingTargets({ weightKg: 60, heightCm: 160, ageYears: 60, sex: 'male', activity: 'sedentary', goal: 'lose' });
    expect(r.targets).toBeNull();
    expect(r.errors).toEqual([REFUSE_LOSE]);
    expect(r.explain).toContain('The 1500 kcal minimum leaves a deficit of only 66 kcal a day (daily burn 1566), under the 100 kcal needed.');
    // maintaining the same person is fine
    expect(startingTargets({ weightKg: 60, heightCm: 160, ageYears: 60, sex: 'male', activity: 'sedentary', goal: 'maintain' }).targets?.cal).toBe(1570);
  });
  it('protein and fat use a reference weight capped at BMI 25, and the explain names it', () => {
    // 150 kg at 170 cm: BMI 25 weight is 72.25 kg
    const r = ok({ weightKg: 150, heightCm: 170, ageYears: 40, sex: 'male', activity: 'moderate', goal: 'lose' });
    expect(r.targets.protein).toBe(Math.round(2.2 * 72.25));
    expect(r.explain.join('\n')).toMatch(/reference weight 72\.25 kg.*BMI 25 at 170 cm/);
    // below BMI 25 the real weight is used
    expect(ok(male).explain.join('\n')).not.toMatch(/reference weight/);
  });
  it.each([[150, 170], [300, 150], [300, 230], [120, 150]])('protein + fat never exceed calories (%i kg, %i cm)', (w, h) => {
    for (const sex of ['male', 'female'] as const) for (const goal of ['lose', 'maintain', 'gain'] as const) {
      const r = startingTargets({ weightKg: w, heightCm: h, ageYears: 90, sex, activity: 'sedentary', goal });
      if (r.targets) expect(r.targets.protein * 4 + r.targets.fat * 9).toBeLessThanOrEqual(r.targets.cal);
    }
  });
  it('when protein and the fat floor cannot fit, protein is reduced, carbs are 0, and it says so', () => {
    const r = ok({ weightKg: 90, heightCm: 185, ageYears: 90, sex: 'female', activity: 'sedentary', goal: 'lose' });
    expect(r.targets.cal).toBe(1200);
    expect(r.targets.carb).toBe(0);
    expect(r.targets.protein * 4 + r.targets.fat * 9).toBeLessThanOrEqual(1200);
    expect(r.explain.join('\n')).toMatch(/protein .*reduced/i);
  });
  it('explain lines use the same rounded numbers as the maths', () => {
    // BMR 1345.25 is rounded to 1345 before the factor: 1345 x 1.2 = 1614
    expect(ok(female).explain.join('\n')).toContain('= 1345 kcal at rest');
    expect(ok(female).explain.join('\n')).toContain('= 1614 kcal');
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
    ['age 17', { ageYears: 17 }], ['age 91', { ageYears: 91 }],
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
  it('returns only known fields', () => {
    const r = validateIntake({ ...male, extra: 'x', __proto__: { y: 1 }, rate: undefined });
    expect(Object.keys(r.intake!).sort()).toEqual(['activity', 'ageYears', 'goal', 'heightCm', 'sex', 'weightKg']);
    expect(validateIntake({ ...male, ageYears: 18 }).errors).toEqual([]);
  });
  it('reports every problem at once and never throws', () => {
    expect(validateIntake({ ...male, ageYears: 5, weightKg: 1 }).errors).toHaveLength(2);
    expect(validateIntake(null).intake).toBeNull();
    expect(validateIntake('x').errors).toHaveLength(1);
  });
});
