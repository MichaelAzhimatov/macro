// 5.5 day-plan — a full day of food from the user's own table: 3–5 meals, protein spread, the day inside every target
import { ZERO, type Food, type Macros, type Targets } from '../../0-core/0.1-data-model';
import type { FoodTable } from '../../1-nutrition/1.2-food-table';
import { closers } from '../../1-nutrition/1.5-closer';
import { allowed } from './allergens';
import { mealGrid, roles, usable, type Skipped } from './grid';
import { nutrientNotes, type NoteProfile } from './notes';

export interface DayPrefs {
  meals?: number;                    // 3–5, default 4
  allergies?: string[];              // food keys or words; never in the plan
  avoid?: string[];                  // same, by choice
  prices?: Record<string, number>;   // price per 100 g or per item, by food key: cheaper first
  profile?: NoteProfile;             // sex and age, for the nutrient notes' share of the reference
}
export interface PlanItem { key: string; qty: number; per: 'g' | 'unit' }
export interface PlannedMeal { items: PlanItem[]; macros: Macros }
/** skipped: foods left out because the plan cannot use them (a dish, or a name that reads as another food), for the screen to say so. */
export interface DayPlan { meals: PlannedMeal[]; totals: Macros; misses: string[]; nutrientNotes: string[]; skipped: Skipped[]; allergyNote?: string; message?: string }

const NEED = {
  protein: 'Add a protein food to your table (chicken, eggs, tofu, lentils…).',
  carb: 'Add a carb food to your table (rice, oats, bread, potatoes…).',
} as const;
/** Protein stays within this share of its running target; more crowds out carbs and costs money. */
const PROTEIN_MAX = 1.2;
const fail = (message: string, skipped: Skipped[]): DayPlan => ({ meals: [], totals: { ...ZERO }, misses: [], nutrientNotes: [], skipped, message });

/** Targets for the first k of n meals: the day's, times k/n (sugar cap and fiber floor too). */
const upTo = (t: Targets, k: number, n: number): Targets =>
  Object.fromEntries(Object.entries(t).map(([key, v]) => [key, (v * k) / n])) as unknown as Targets;

export const ALLERGY_NOTE = 'Allergies are matched by food names only — check labels (sauces, mixes, granola can hide them).';

/** Each meal is closed by 1.5 against the running share of the day, so protein and calories spread evenly. Same input, same plan. */
export function dayPlan(targets: Targets, table: FoodTable, prefs: DayPrefs): DayPlan {
  const p = build(targets, table, prefs);
  return prefs.allergies?.length ? { ...p, allergyNote: ALLERGY_NOTE } : p;
}

function build(targets: Targets, table: FoodTable, prefs: DayPrefs): DayPlan {
  const n = Math.min(5, Math.max(3, Math.round(prefs.meals ?? 4)));
  const avoid = [...(prefs.allergies ?? []), ...(prefs.avoid ?? [])];
  const { foods, skipped } = usable([...new Set(table.foods.values())].filter((f) => allowed(f, avoid)), table);
  const r = roles(foods, prefs.prices ?? {});
  if (!r.protein.length) return fail(NEED.protein, skipped);
  if (!r.carb.length) return fail(NEED.carb, skipped);
  const byKey = new Map(foods.map((f) => [f.key, f]));
  const meals: PlannedMeal[] = [], used: { food: Food; qty: number }[] = [];
  let sofar: Macros = { ...ZERO }, last: string[] = [];
  for (let k = 1; k <= n; k++) {
    const goal = upTo(targets, k, n);
    let found: ReturnType<typeof closers>;
    try { found = closers(sofar, goal, table, mealGrid(r, k - 1, k === n), 1, { proteinMax: PROTEIN_MAX * goal.protein }); }
    catch (e) { return fail(`Couldn't plan meal ${k}: ${(e as Error).message}.`, skipped); }   // never throw on a valid table
    const best = found[0];
    if (!best) return fail(`No mix of your foods fits meal ${k} of ${n}. Add more foods to your table, or try ${n === 3 ? 4 : n - 1} meals.`, skipped);
    const items = best.parts.map((part) => {
      const [, q, key] = /^(\d+(?:\.\d+)?)g? (.+)$/.exec(part)!;
      const food = byKey.get(key!)!;
      used.push({ food, qty: +q! });
      return { key: key!, qty: +q!, per: food.per };
    });
    meals.push({ items, macros: best.add });
    sofar = best.end; last = best.misses;
  }
  const floor = (0.25 * targets.protein) / n;
  const low = meals.flatMap((m, i) => (m.macros.protein < floor ? [`meal ${i + 1} protein ${m.macros.protein} g, under ${Math.round(floor)} g`] : []));
  const kcal = 4 * targets.protein + 4 * targets.carb + 9 * targets.fat, gap = targets.cal - kcal;
  const sums = Math.abs(gap) > 0.05 * targets.cal ? [`your protein, carb and fat targets add up to ${Math.round(kcal)} kcal, ${Math.round(Math.abs(gap))} ${gap > 0 ? 'under' : 'over'} ${targets.cal} — something has to ${gap > 0 ? 'go over' : 'fall short'}`] : [];
  const over = sofar.protein > PROTEIN_MAX * targets.protein ? [`protein ${sofar.protein} g, over your ${targets.protein} g target`] : [];
  return { meals, totals: sofar, misses: [...sums, ...last, ...over, ...low], nutrientNotes: nutrientNotes(used, prefs.profile), skipped };
}
