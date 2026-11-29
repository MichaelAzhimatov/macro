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

/** Why something is in the "confirm" list: no value and no look-alike; a per-item food whose look-alike cannot be used without its grams; or meal text no food matched. */
export type Reason = 'link-usda' | 'add-grams' | 'not-in-your-foods';
/** Per nutrient: `floor` = what measured values add up to; `likely` = measured plus estimated; energy (kcal) by how well it is known; what to confirm, with its energy. */
export interface Tally { floor: number; likely: number; measuredCal: number; estimatedCal: number; unknown: Map<string, { cal: number; reason: Reason }> }
export interface Intake { by: Record<MicroKey, Tally>; cal: number; eaten: Set<string> }

const blank = (): Tally => ({ floor: 0, likely: 0, measuredCal: 0, estimatedCal: 0, unknown: new Map() });
const note = (t: Tally, name: string, cal: number, reason: Reason) => t.unknown.set(name, { reason, cal: (t.unknown.get(name)?.cal ?? 0) + cal });
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;

/** Add up the days. Each meal's ingredient list (its name) is priced through the food table. An ingredient adds its amount times the food's own value (measured), else
 *  its grams times the per-gram value of its confirmed USDA look-alike (estimated; a per-item food needs its `unit_g` for that), else nothing and it is listed to confirm.
 *  Meal text that matched no food is listed too. Per meal the known energy never exceeds the meal's own calories; whatever could not be priced stays unknown. */
export function intake(days: Day[], table: FoodTable): Intake {
  const out: Intake = { by: Object.fromEntries(MICRO_KEYS.map((k) => [k, blank()])) as Record<MicroKey, Tally>, cal: 0, eaten: new Set() };
  for (const d of days) {
    for (const m of realMeals(d)) {
      const mealCal = finite(m.cal) ? m.cal : 0;
      out.cal += mealCal;
      if (typeof m.name !== 'string') continue;
      const meas = Object.fromEntries(MICRO_KEYS.map((k) => [k, 0])) as Record<MicroKey, number>, est = { ...meas };
      const priced = price(m.name, table);
      let pricedCal = 0;
      for (const u of priced.used) {
        const food = table.foods.get(u.key);
        if (!food) continue;
        out.eaten.add(food.key.toLowerCase());
        const cal = food.macros.cal * u.amount;
        pricedCal += cal;
        const grams = food.per === 'g' ? u.amount : food.unit_g ? u.amount * food.unit_g : null;   // the look-alike's values are per gram
        for (const k of MICRO_KEYS) {
          const own = food.micros?.[k], near = food.ref?.micros?.[k], t = out.by[k];
          if (finite(own)) { t.floor += own * u.amount; t.likely += own * u.amount; meas[k] += cal; }
          else if (finite(near) && grams !== null) { t.likely += near * grams; est[k] += cal; }
          else note(t, food.key, cal, finite(near) ? 'add-grams' : 'link-usda');
        }
      }
      const loose = Math.max(0, mealCal - pricedCal) / Math.max(1, priced.unmatched.length);   // energy no food accounts for, shared by the words nothing matched
      for (const k of MICRO_KEYS) {
        for (const u of priced.unmatched) note(out.by[k], u.text, loose, 'not-in-your-foods');
        const measured = Math.min(meas[k], mealCal);
        out.by[k].measuredCal += measured;
        out.by[k].estimatedCal += Math.min(est[k], mealCal - measured);
      }
    }
  }
  return out;
}
