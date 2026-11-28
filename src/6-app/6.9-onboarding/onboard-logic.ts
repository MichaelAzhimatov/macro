// 6.9 onboarding — pure form logic: typed strings and units to a 5.2 intake, and back
import type { Targets } from '../../0-core/0.1-data-model';
import { inToCm, lbToKg, startingTargets, validateIntake, type Intake } from '../../5-coach/5.2-intake';

export interface OnboardForm {
  weight: string; wUnit: 'lb' | 'kg';
  hUnit: 'ft+in' | 'cm'; ft: string; inch: string; cm: string;
  age: string; sex: Intake['sex'] | ''; activity: Intake['activity']; goal: Intake['goal'];
  rate: string;   // optional, in the chosen weight unit per week
}

export const ACTIVITY: Record<Intake['activity'], string> = {
  sedentary: 'Desk job, little exercise',
  light: 'Light exercise, 1 to 3 days a week',
  moderate: 'Moderate exercise, 3 to 5 days a week',
  very: 'Hard exercise, 6 to 7 days a week',
  extra: 'Very hard exercise or a physical job',
};

export const blankForm = (): OnboardForm => ({
  weight: '', wUnit: 'lb', hUnit: 'ft+in', ft: '', inch: '', cm: '', age: '', sex: '', activity: 'light', goal: 'maintain', rate: '',
});

const num = (s: string) => (s.trim() === '' ? NaN : Number(s));
const round = (x: number, dp: number) => +x.toFixed(dp);

/** The form as the raw object `validateIntake` checks. Blank or non-numeric fields become NaN. */
export function toRaw(f: OnboardForm): Record<string, unknown> {
  const kg = (x: number) => (f.wUnit === 'lb' ? lbToKg(x) : x);
  const heightCm = f.hUnit === 'cm' ? num(f.cm) : inToCm(num(f.ft) * 12 + (f.inch.trim() === '' ? 0 : num(f.inch)));
  return {
    weightKg: round(kg(num(f.weight)), 2), heightCm: round(heightCm, 1), ageYears: num(f.age),
    sex: f.sex, activity: f.activity, goal: f.goal,
    ...(f.rate.trim() === '' ? {} : { rate: round(kg(num(f.rate)), 2) }),
  };
}

const NAMES: Record<string, string> = { weightKg: 'weight (kg)', heightCm: 'height (cm)', ageYears: 'age' };

export type Calculated = { intake: Intake; targets: Targets; explain: string[] } | { errors: string[] };

/** Validate, then compute starting targets. Every problem, including 5.2's refusals, comes back as plain text. */
export function calculate(f: OnboardForm): Calculated {
  const v = validateIntake(toRaw(f));
  if (!v.intake) return { errors: v.errors.map((e) => e.replace(/weightKg|heightCm|ageYears/, (k) => NAMES[k]!)) };
  const r = startingTargets(v.intake);
  return r.targets ? { intake: v.intake, targets: r.targets, explain: r.explain } : { errors: r.errors };
}

/** A saved intake back into the form (kg and cm), for editing later. */
export const fromIntake = (i: Intake): OnboardForm => ({
  ...blankForm(), weight: String(i.weightKg), wUnit: 'kg', hUnit: 'cm', cm: String(i.heightCm), age: String(i.ageYears),
  sex: i.sex, activity: i.activity, goal: i.goal, rate: i.rate === undefined ? '' : String(i.rate),
});
