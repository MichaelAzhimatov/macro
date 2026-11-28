// 1.8 nutrient-gaps — per vitamin and mineral: average intake, share of the reference, how much of the intake is known, and what to eat
import { MICRO_KEYS, type Day, type MicroKey } from '../../0-core/0.1-data-model/index';
import type { FoodTable } from '../1.2-food-table/index';
import { reference } from '../../4-food-data/4.5-nutrients/index';
import type { Intake as Profile } from '../../5-coach/5.2-intake/index';
import { defaultToday, intake, windowDays } from './intake';

/** Below this share of the reference, with enough of the intake known, a nutrient is "low". */
export const LOW = 0.7;
/** Below this share of the window's energy coming from foods that have the value, the nutrient is "unknown": too little is measured to judge. */
export const MIN_KNOWN = 0.5;

export type State = 'low' | 'ok' | 'over-UL' | 'unknown';
export interface NutrientRow {
  nutrient: MicroKey;
  avg: number | null;        // per day over the days counted; a lower bound, as foods without the value add nothing
  reference: number | null;  // RDA/AI for this sex and age; null when there is none
  pct: number | null;        // avg as a share of the reference (1 = 100 %)
  known: number;             // 0..1: share of the window's energy that came from foods with this value
  state: State;
  ul?: number;               // the upper limit, when one applies to food
  note?: string;
  foods: string[];           // up to 3 of your own foods that have it: eaten in the window first, then richest per calorie
}

/** Up to 3 foods from the user's own table that have the nutrient (> 0): eaten in the window first, then most per calorie, then by name. */
function topFoods(table: FoodTable, k: MicroKey, eaten: Set<string>): string[] {
  return [...new Set(table.foods.values())]
    .filter((f) => (f.micros?.[k] ?? 0) > 0 && f.macros.cal > 0)
    .map((f) => ({ key: f.key, eaten: eaten.has(f.key.toLowerCase()), density: f.micros![k]! / f.macros.cal }))
    .sort((a, b) => Number(b.eaten) - Number(a.eaten) || b.density - a.density || a.key.localeCompare(b.key))
    .slice(0, 3).map((f) => f.key);
}

/** The window is the complete days (before `today`, with meals) in the last `window` calendar days; `today` defaults to the day after the latest logged day. */
export function nutrientReport(days: Day[], table: FoodTable, profile: Profile, window = 14, today = defaultToday(days)): NutrientRow[] {
  const used = windowDays(days, today, window);
  const got = intake(used, table);
  return MICRO_KEYS.map((k) => {
    const ref = reference(k, profile.sex, profile.ageYears);
    const known = got.cal > 0 ? got.knownCal[k] / got.cal : 0;
    const avg = used.length ? got.total[k] / used.length : null;
    const pct = avg !== null && ref ? avg / ref.value : null;
    const ul = ref?.ul !== undefined && ref.ulFromFood ? ref.ul : undefined;
    const state: State = !ref || avg === null || known < MIN_KNOWN ? 'unknown'
      : ul !== undefined && avg > ul ? 'over-UL'
      : ref.lowMatters && pct! < LOW ? 'low' : 'ok';
    return {
      nutrient: k, avg, reference: ref?.value ?? null, pct, known, state,
      ...(ul === undefined ? {} : { ul }), ...(ref?.note ? { note: ref.note } : {}), foods: topFoods(table, k, got.eaten),
    };
  });
}
