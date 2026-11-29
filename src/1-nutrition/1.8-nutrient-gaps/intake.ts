// 1.8 nutrient-gaps — what a window of logged days contained: measured, estimated (from a confirmed USDA look-alike) and unknown
import { MICRO_KEYS, type Day, type Meal, type MicroKey } from '../../0-core/0.1-data-model/index';
import { price } from '../1.1-parser/index';
import type { FoodTable } from '../1.2-food-table/index';

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const dayNo = (iso: string) => Math.floor(Date.parse(iso + 'T00:00:00Z') / 86_400_000);
const realMeals = (d: Day): Meal[] => (Array.isArray(d.meals) ? d.meals.filter((m): m is Meal => !!m && typeof m === 'object') : []);

/** Complete days in the window: before `today`, within the last `window` calendar days, with a real meal. A repeated date counts once (the later wins). */
export function windowDays(days: Day[], today: string, window: number): Day[] {
  const byDate = new Map<string, Day>();
  for (const d of days) if (d && ISO.test(d.date)) byDate.set(d.date, d);
  return [...byDate.values()].filter((d) => d.date < today && dayNo(d.date) >= dayNo(today) - window && realMeals(d).length > 0);
}

/** Per nutrient: `floor` = what measured values add up to; `likely` = measured plus estimated; energy (kcal) by how well it is known; foods that have no value at all. */
export interface Tally { floor: number; likely: number; measuredCal: number; estimatedCal: number; unknownFoods: Map<string, number> }
export interface Intake { by: Record<MicroKey, Tally>; cal: number; eaten: Set<string> }

const blank = (): Tally => ({ floor: 0, likely: 0, measuredCal: 0, estimatedCal: 0, unknownFoods: new Map() });
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;

/** Add up the days. Each meal's ingredient list (its name) is priced through the food table. An ingredient adds its amount times the food's own value (measured),
 *  else times the value of its confirmed USDA look-alike (estimated), else nothing, and its food is listed as one to confirm. Per meal the known energy never exceeds
 *  the meal's own calories; whatever the parser could not price stays unknown. */
export function intake(days: Day[], table: FoodTable): Intake {
  const out: Intake = { by: Object.fromEntries(MICRO_KEYS.map((k) => [k, blank()])) as Record<MicroKey, Tally>, cal: 0, eaten: new Set() };
  for (const d of days) {
    for (const m of realMeals(d)) {
      const mealCal = finite(m.cal) ? m.cal : 0;
      out.cal += mealCal;
      if (typeof m.name !== 'string') continue;
      const meas = Object.fromEntries(MICRO_KEYS.map((k) => [k, 0])) as Record<MicroKey, number>, est = { ...meas };
      for (const u of price(m.name, table).used) {
        const food = table.foods.get(u.key);
        if (!food) continue;
        out.eaten.add(food.key.toLowerCase());
        const cal = food.macros.cal * u.amount;
        for (const k of MICRO_KEYS) {
          const own = food.micros?.[k], near = food.ref?.micros?.[k];
          const t = out.by[k];
          if (finite(own)) { t.floor += own * u.amount; t.likely += own * u.amount; meas[k] += cal; }
          else if (finite(near)) { t.likely += near * u.amount; est[k] += cal; }
          else t.unknownFoods.set(food.key, (t.unknownFoods.get(food.key) ?? 0) + cal);
        }
      }
      for (const k of MICRO_KEYS) {
        const measured = Math.min(meas[k], mealCal);
        out.by[k].measuredCal += measured;
        out.by[k].estimatedCal += Math.min(est[k], mealCal - measured);
      }
    }
  }
  return out;
}
