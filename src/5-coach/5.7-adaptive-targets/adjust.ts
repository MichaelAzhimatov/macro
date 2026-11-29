// 5.7 adaptive-targets — the weekly calorie change: energy use plus the goal's rate, capped at 150 kcal, floors kept
import type { Targets } from '../../0-core/0.1-data-model';
import { FLOOR, GOAL, MIN_DEFICIT, REFUSE_LOSE, type Intake } from '../5.2-intake';
import type { Estimate } from './estimate';

export interface Adjustment { targets: Targets | null; change: number; reason: string; error?: string }

const CAP = 150, KCAL_PER_KG = 7700, KG_PER_LB = 0.45359237;
const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
const lbOf = (kg: number) => Math.round((kg / KG_PER_LB) * 10) / 10;
const round10 = (n: number) => Math.round(n / 10) * 10;

function goalWords(goal: Intake['goal'], kg: number) {
  return goal === 'maintain' ? 'keep your weight' : `${goal} ${lbOf(kg)} lb a week`;
}

/** Protein and fat stay; carbs take the change (4 kcal a gram, never below 0). Fiber and sugar stay as they are. */
const withCalories = (t: Targets, cal: number): Targets => ({ ...t, cal, carb: Math.max(0, Math.round(t.carb + (cal - t.cal) / 4)) });

/** New targets for the week, or none: too little data, or a lose goal with no safe room above the floor (5.2's refusal). A noisy week holds the target. */
export function weeklyAdjustment(e: Estimate, t: Targets, i: Intake): Adjustment {
  if (e.kcal === null) return { targets: null, change: 0, reason: e.lines[0] ?? 'Not enough data yet.' };
  if (e.noisy) return { targets: t, change: 0, reason: 'Weight moved a lot — holding your target this week.' };
  const floor = FLOOR[i.sex];
  if (i.goal === 'lose' && e.kcal - floor < MIN_DEFICIT) return { targets: null, change: 0, reason: `Your energy use is ~${fmt(e.kcal)} kcal a day, too close to the ${fmt(floor)} kcal minimum.`, error: REFUSE_LOSE };
  const kg = i.rate ?? Math.abs(GOAL[i.goal].rate), sign = Math.sign(GOAL[i.goal].rate);   // 5.2's default rate and its direction
  const raw = round10(e.kcal + (sign * kg * KCAL_PER_KG) / 7), aim = Math.max(floor, raw);
  const cal = Math.max(floor, Math.min(t.cal + CAP, Math.max(t.cal - CAP, aim)));
  const head = `You used ~${fmt(e.kcal)} kcal a day over ${e.days} days (an approximation); to ${goalWords(i.goal, kg)}: ${fmt(aim)}`;
  const capped = cal !== aim ? ` — this week ${fmt(cal)} (changes are capped at ${CAP} kcal a week)` : '';
  const floored = aim <= raw ? '' : i.goal === 'lose'
    ? ` — at the ${fmt(floor)} minimum you'd lose about ${lbOf(((e.kcal - floor) * 7) / KCAL_PER_KG)} lb a week`
    : ` (raised to the ${fmt(floor)} kcal minimum)`;
  return { targets: withCalories(t, cal), change: cal - t.cal, reason: `${head}${floored}${capped}.` };
}
