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

const PLAIN = /^\d+(\.\d*)?$|^\.\d+$/;
const num = (s: string) => (s.trim() === '' ? NaN : Number(s));
const round = (x: number, dp: number) => +x.toFixed(dp);

/** The form as the raw object `validateIntake` checks. Blank or non-numeric fields become NaN. */
export function toRaw(f: OnboardForm): Record<string, unknown> {
  const kg = (x: number) => (f.wUnit === 'lb' ? lbToKg(x) : x);
  const heightCm = f.hUnit === 'cm' ? num(f.cm) : inToCm(num(f.ft) * 12 + (f.inch.trim() === '' ? 0 : num(f.inch)));
  return {
    weightKg: round(kg(num(f.weight)), 2), heightCm: round(heightCm, 1), ageYears: num(f.age),
    sex: f.sex, activity: f.activity, goal: f.goal,
    ...(f.goal === 'maintain' || f.rate.trim() === '' ? {} : { rate: round(kg(num(f.rate)), 2) }),
  };
}

const NAMES: Record<string, string> = { weightKg: 'weight (kg)', heightCm: 'height (cm)', ageYears: 'age' };

export type Calculated = { intake: Intake; targets: Targets; explain: string[] } | { errors: string[]; explain?: string[] };

const KG = 0.45359237;
/** 5.2 speaks kg and cm; say weights in lb when the user typed lb. */
const inUnit = (e: string, f: OnboardForm) =>
  e.replace(/weightKg|heightCm|ageYears/, (k) => NAMES[k]!)
    .replace(/(\d+(?:\.\d+)?) kg/g, (m, x) => (f.wUnit === 'lb' ? `${round(Number(x) / KG, 2)} lb` : m));

/** Validate, then compute starting targets. Every problem, including 5.2's refusals (with the working), comes back as text. */
export function calculate(f: OnboardForm): Calculated {
  const v = validateIntake(toRaw(f));
  if (!v.intake) return { errors: v.errors.map((e) => inUnit(e, f)) };
  const r = startingTargets(v.intake);
  return r.targets ? { intake: v.intake, targets: r.targets, explain: r.explain } : { errors: r.errors, explain: r.explain };
}

const convert = (s: string, k: number, dp: number) => (PLAIN.test(s.trim()) ? String(round(Number(s) * k, dp)) : s);

/** Change a unit toggle and convert what is already typed, so the number still means the same thing. */
export function setUnit(f: OnboardForm, which: 'wUnit' | 'hUnit', unit: OnboardForm['wUnit'] | OnboardForm['hUnit']): OnboardForm {
  if (f[which] === unit) return f;
  if (which === 'wUnit') {
    const k = unit === 'kg' ? KG : 1 / KG;
    return { ...f, wUnit: unit as OnboardForm['wUnit'], weight: convert(f.weight, k, unit === 'kg' ? 1 : 1), rate: convert(f.rate, k, 2) };
  }
  if (unit === 'cm') {
    const blank = f.ft.trim() === '' && f.inch.trim() === '';
    const inches = Number(f.ft || 0) * 12 + Number(f.inch || 0);
    return { ...f, hUnit: 'cm', cm: blank || !Number.isFinite(inches) ? f.cm : String(round(inToCm(inches), 1)) };
  }
  if (!PLAIN.test(f.cm.trim())) return { ...f, hUnit: 'ft+in' };
  const total = round(Number(f.cm) / 2.54, 1), ft = Math.floor(total / 12);
  return { ...f, hUnit: 'ft+in', ft: String(ft), inch: String(round(total - ft * 12, 1)) };
}

/** A saved intake back into the form (kg and cm), for editing later. */
export const fromIntake = (i: Intake): OnboardForm => ({
  ...blankForm(), weight: String(i.weightKg), wUnit: 'kg', hUnit: 'cm', cm: String(i.heightCm), age: String(i.ageYears),
  sex: i.sex, activity: i.activity, goal: i.goal, rate: i.rate === undefined ? '' : String(i.rate),
});
