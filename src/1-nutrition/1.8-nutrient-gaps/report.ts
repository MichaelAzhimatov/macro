// 1.8 nutrient-gaps — per vitamin and mineral: a range (floor to likely), how much of it is measured, estimated or unknown, and a plain verdict
import { MICRO_KEYS, type Day, type MicroKey } from '../../0-core/0.1-data-model/index';
import type { FoodTable } from '../1.2-food-table/index';
import { reference } from '../../4-food-data/4.5-nutrients/index';
import type { Intake as Profile } from '../../5-coach/5.2-intake/index';
import { intake, windowDays, type Reason } from './intake';

/** The verdict is not judged when more than this share of the energy has no value at all, measured or estimated. */
export const MAX_UNKNOWN = 1 / 3;

/** `measured` = replaced by a recent blood test (see `addHealthContext`). */
export type Verdict = 'measured' | 'enough' | 'probably-enough' | 'possibly-low' | 'likely-low' | 'cant-be-sure' | 'cant-tell' | 'over-limit';
export interface Coverage { measured: number; estimated: number; unknown: number }   // shares of the window's calories, adding to 1
export interface NutrientRow {
  nutrient: MicroKey;
  floor: number | null;      // per day: measured values only (a lower bound)
  likely: number | null;     // per day: measured plus estimated
  coverage: Coverage;
  reference: number | null;  // RDA, or AI for nutrients with no RDA
  ear: number | null;        // the amount that covers half of people; null for AI-only nutrients
  ul?: number;               // the upper limit, when one applies to food (sodium: the CDRR, see `limitName`)
  limitName?: 'UL' | 'CDRR';
  verdict: Verdict;
  confirm: { name: string; reason: Reason; cal: number }[];   // what would fix an unknown, most energy first: link a food to a USDA look-alike, add grams per item, or add a food the meal text did not match
  foods: string[];           // up to 3 of your own foods that have it: eaten in the window first, then richest per calorie
  note?: string;
}

/** Up to 3 foods from the user's own table that have the nutrient (> 0): eaten in the window first, then most per calorie, then by name. */
function topFoods(table: FoodTable, k: MicroKey, eaten: Set<string>): string[] {
  return [...new Set(table.foods.values())]
    .filter((f) => (f.micros?.[k] ?? 0) > 0 && f.macros.cal > 0)
    .map((f) => ({ key: f.key, eaten: eaten.has(f.key.toLowerCase()), density: f.micros![k]! / f.macros.cal }))
    .sort((a, b) => Number(b.eaten) - Number(a.eaten) || b.density - a.density || a.key.localeCompare(b.key))
    .slice(0, 3).map((f) => f.key);
}

type Ref = NonNullable<ReturnType<typeof reference>>;

/** Judged on `likely`, never on a bare floor: over a food limit first, then "can't tell" when too little is known, then the EAR / RDA / AI cut-offs. */
function judge(floor: number, likely: number, cov: Coverage, ref: Ref): Verdict {
  const over = ref.ul !== undefined && ref.ulFromFood;
  if (over && floor > ref.ul!) return 'over-limit';
  if (cov.unknown > MAX_UNKNOWN + 1e-9) return 'cant-tell';
  if (over && likely > ref.ul!) return 'over-limit';
  if (ref.ear === undefined) return likely >= ref.value ? 'enough' : 'cant-be-sure';   // an AI says "enough" above it, never "low" below it
  if (likely < ref.ear) return 'likely-low';
  if (likely >= ref.value) return 'enough';
  return likely >= (ref.ear + ref.value) / 2 ? 'probably-enough' : 'possibly-low';
}

export interface HealthRow extends Omit<NutrientRow, 'verdict'> {
  verdict: Verdict;
  foodVerdict?: Verdict;                                  // the verdict from food, kept when a blood test replaced it
  lab?: { text: string; date: string; fresh: boolean };   // "18 ng/mL", "12 Oct": shown as typed
  retest?: boolean;                                       // the blood test is older than 6 months: the food verdict stands and a re-test is suggested
  context?: string;                                       // a line where more than food matters
}

/** The window is the complete days (before `today`, with meals) in the last `window` calendar days. `today` is required: the caller's real date. */
export function nutrientReport(days: Day[], table: FoodTable, profile: Profile, today: string, window = 14): NutrientRow[] {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(today) || new Date(today + 'T00:00:00Z').toISOString().slice(0, 10) !== today) {
    throw new Error(`nutrientReport: invalid today "${today}", expected a real YYYY-MM-DD date`);
  }
  const used = windowDays(days, today, window);
  const got = intake(used, table);
  return MICRO_KEYS.map((k) => {
    const t = got.by[k], ref = reference(k, profile.sex, profile.ageYears);
    const measured = got.cal > 0 ? t.measuredCal / got.cal : 0, estimated = got.cal > 0 ? t.estimatedCal / got.cal : 0;
    const coverage = { measured, estimated, unknown: Math.max(0, 1 - measured - estimated) };
    const n = used.length;
    const floor = n ? t.floor / n : null, likely = n ? t.likely / n : null;
    const ul = ref?.ul !== undefined && ref.ulFromFood ? ref.ul : undefined;
    return {
      nutrient: k, floor, likely, coverage, reference: ref?.value ?? null, ear: ref?.ear ?? null,
      ...(ul === undefined ? {} : { ul, limitName: ref!.limitName }), ...(ref?.note ? { note: ref.note } : {}),
      verdict: ref && floor !== null && likely !== null ? judge(floor, likely, coverage, ref) : 'cant-tell',
      confirm: [...t.unknown].sort((a, b) => b[1].cal - a[1].cal || a[0].localeCompare(b[0])).map(([name, x]) => ({ name, reason: x.reason, cal: x.cal })),
      foods: topFoods(table, k, got.eaten),
    };
  });
}
