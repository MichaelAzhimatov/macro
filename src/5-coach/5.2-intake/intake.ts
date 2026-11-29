// 5.2 intake — starting targets from a first meeting, with published formulas and a plain-words trail
import { asObj, oneOf } from '../../0-core/0.3-import-export';
import type { Targets } from '../../0-core/0.1-data-model';

export interface Intake {
  weightKg: number;
  heightCm: number;
  ageYears: number;
  sex: 'male' | 'female';
  activity: 'sedentary' | 'light' | 'moderate' | 'very' | 'extra';
  goal: 'lose' | 'maintain' | 'gain';
  rate?: number; // kg of body weight per week
}

const ACTIVITY = { sedentary: 1.2, light: 1.375, moderate: 1.55, very: 1.725, extra: 1.9 } as const;
export const GOAL = {   // protein g/kg, default kg/week (signed), words
  lose: { protein: 2.2, rate: -0.5 }, maintain: { protein: 1.8, rate: 0 }, gain: { protein: 1.8, rate: 0.25 },
} as const;
export const FLOOR = { female: 1200, male: 1500 } as const;
export const MIN_DEFICIT = 100;   // kcal a day the calorie floor must leave for a lose goal
const KCAL_PER_KG = 7700, FAT_SHARE = 0.27, FAT_MIN_PER_KG = 0.6, FIBER_PER_1000 = 14, SUGAR_SHARE = 0.1;

export const lbToKg = (lb: number) => lb * 0.45359237;
export const inToCm = (inch: number) => inch * 2.54;

const RANGE = { ageYears: [18, 90], weightKg: [30, 300], heightCm: [120, 230] } as const;

const FIELDS = ['weightKg', 'heightCm', 'ageYears', 'sex', 'activity', 'goal'] as const;
export const REFUSE_LOSE = "Losing weight through diet alone isn't advisable for this profile — please speak with a doctor.";

/** Never throws: returns the clean intake (known fields only) or null with every problem listed. */
export function validateIntake(raw: unknown): { intake: Intake | null; errors: string[] } {
  let o: Record<string, unknown>;
  try { o = asObj(raw); } catch { return { intake: null, errors: ['intake must be an object'] }; }
  const errors: string[] = [];
  const check = (f: () => void) => { try { f(); } catch (e) { errors.push((e as Error).message); } };
  for (const [k, [lo, hi]] of Object.entries(RANGE)) {
    const v = o[k];
    if (typeof v !== 'number' || !Number.isFinite(v) || v < lo! || v > hi!) errors.push(`${k} must be a number from ${lo} to ${hi}`);
  }
  check(() => oneOf(o, 'sex', ['male', 'female']));
  check(() => oneOf(o, 'activity', Object.keys(ACTIVITY) as (keyof typeof ACTIVITY)[]));
  check(() => oneOf(o, 'goal', ['lose', 'maintain', 'gain']));
  const rate = o.rate;
  if (rate !== undefined && (typeof rate !== 'number' || !(rate >= 0 && rate <= 1))) errors.push('rate must be from 0 to 1 kg per week');
  else if (o.goal === 'lose' && typeof o.weightKg === 'number' && o.weightKg >= RANGE.weightKg[0] && (rate ?? -GOAL.lose.rate) > o.weightKg * 0.01) {
    errors.push(`losing ${rate ?? -GOAL.lose.rate} kg per week is more than 1% of body weight; give a smaller rate`);
  }
  if (errors.length) return { intake: null, errors };
  const intake = Object.fromEntries(FIELDS.map((k) => [k, o[k]])) as unknown as Intake;
  return { intake: rate === undefined ? intake : { ...intake, rate: rate as number }, errors };
}

/** Protein, fat and carbs for a calorie target; protein and fat use a reference weight capped at BMI 25. */
function macros(i: Intake, cal: number, explain: string[]): { protein: number; fat: number; carb: number } {
  const ref = Math.min(i.weightKg, Math.round(25 * (i.heightCm / 100) ** 2 * 100) / 100);
  if (ref < i.weightKg) explain.push(`Protein and fat use a reference weight ${ref} kg (BMI 25 at ${i.heightCm} cm), not your ${i.weightKg} kg.`);
  let protein = Math.round(GOAL[i.goal].protein * ref);
  const fatShare = Math.round((cal * FAT_SHARE) / 9), fat = Math.max(fatShare, Math.round(FAT_MIN_PER_KG * ref));
  const room = Math.floor((cal - fat * 9) / 4);
  explain.push(`Protein: ${GOAL[i.goal].protein} g per kg x ${ref} kg = ${protein} g.`);
  explain.push(fat === fatShare ? `Fat: ${FAT_SHARE * 100}% of ${cal} kcal / 9 = ${fat} g.` : `Fat: ${FAT_SHARE * 100}% of calories would be ${fatShare} g, below the ${FAT_MIN_PER_KG} g per kg minimum, so ${fat} g.`);
  const carbRaw = (cal - protein * 4 - fat * 9) / 4;
  let carb = Math.round(carbRaw) + 0;   // + 0 avoids -0
  if (carbRaw < 0) {
    explain.push(`Protein ${protein} g and fat ${fat} g would use more than ${cal} kcal, so protein is reduced to ${room} g and carbs are 0 g.`);
    protein = room; carb = 0;
  } else explain.push(`Carbs: the rest, (${cal} - ${protein} x 4 - ${fat} x 9) / 4 = ${carb} g.`);
  return { protein, fat, carb };
}

/** Takes a validated intake. Every step adds one line to `explain`. `targets` is null (with `errors`) only
 *  when a lose goal cannot be met safely: the calorie floor leaves under 100 kcal a day of deficit. */
export function startingTargets(i: Intake): { targets: Targets | null; explain: string[]; errors: string[] } {
  const explain: string[] = [];
  const bmr = Math.round(10 * i.weightKg + 6.25 * i.heightCm - 5 * i.ageYears + (i.sex === 'male' ? 5 : -161));
  explain.push(`BMR (Mifflin-St Jeor): 10 x ${i.weightKg} kg + 6.25 x ${i.heightCm} cm - 5 x ${i.ageYears} y ${i.sex === 'male' ? '+ 5' : '- 161'} = ${bmr} kcal at rest.`);
  const tdee = Math.round(bmr * ACTIVITY[i.activity]);
  explain.push(`Daily burn: ${bmr} x ${ACTIVITY[i.activity]} (${i.activity} activity) = ${tdee} kcal.`);
  const kgPerWeek = i.goal === 'maintain' ? 0 : Math.abs(i.rate ?? GOAL[i.goal].rate) * (i.goal === 'lose' ? -1 : 1);
  const adj = Math.round((kgPerWeek * KCAL_PER_KG) / 7);
  explain.push(`Goal ${i.goal}: ${kgPerWeek} kg/week x ${KCAL_PER_KG} kcal per kg / 7 days = ${adj >= 0 ? '+' : ''}${adj} kcal a day.`);
  const floor = FLOOR[i.sex];
  if (i.goal === 'lose' && tdee - floor < MIN_DEFICIT) {
    explain.push(floor >= tdee
      ? `The ${floor} kcal minimum is at or above your ${tdee} kcal daily burn, so there is no safe room to lose weight.`
      : `The ${floor} kcal minimum leaves a deficit of only ${tdee - floor} kcal a day (daily burn ${tdee}), under the ${MIN_DEFICIT} kcal needed.`);
    return { targets: null, explain, errors: [REFUSE_LOSE] };
  }
  let cal = Math.round((tdee + adj) / 10) * 10;
  if (cal < floor) {
    explain.push(`Calories would be ${cal}, below the ${floor} kcal minimum for ${i.sex === 'male' ? 'men' : 'women'}, so they are raised to ${floor}.`
      + (i.goal === 'lose' ? ` The deficit was reduced to ${tdee - floor} kcal a day to keep intake safe.` : ''));
    cal = floor;
  } else explain.push(`Calories: ${tdee} ${adj >= 0 ? '+' : '-'} ${Math.abs(adj)}, rounded to ${cal} kcal.`);
  const { protein, fat, carb } = macros(i, cal, explain);
  const fiberMin = Math.round((cal / 1000) * FIBER_PER_1000), sugarMax = Math.round((cal * SUGAR_SHARE) / 4);
  explain.push(`Fiber: ${FIBER_PER_1000} g per 1000 kcal = ${fiberMin} g. Sugar limit: ${SUGAR_SHARE * 100}% of calories / 4 = ${sugarMax} g.`);
  return { targets: { cal, protein, carb, fat, sugarMax, fiberMin }, explain, errors: [] };
}
