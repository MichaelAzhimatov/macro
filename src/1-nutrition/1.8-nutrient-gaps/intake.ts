// 1.8 nutrient-gaps — what a window of logged days contained: vitamins and minerals from known foods, and how much of the energy that covers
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

/** The day after the latest logged day, so the latest day counts as complete. */
export const defaultToday = (days: Day[]): string => {
  const latest = days.filter((d) => d && ISO.test(d.date)).reduce((m, d) => (d.date > m ? d.date : m), '');
  return latest ? new Date(Date.parse(latest + 'T00:00:00Z') + 86_400_000).toISOString().slice(0, 10) : '';
};

export interface Intake { total: Record<MicroKey, number>; knownCal: Record<MicroKey, number>; cal: number; eaten: Set<string> }

/** Add up the days: each meal's ingredient list (its name) is priced through the food table, and an ingredient adds its amount times the food's value
 *  where the food has one. `knownCal` is the energy of those ingredients (never more than the meal's own calories); `cal` is all the meals' energy. */
export function intake(days: Day[], table: FoodTable): Intake {
  const zero = () => Object.fromEntries(MICRO_KEYS.map((k) => [k, 0])) as Record<MicroKey, number>;
  const out: Intake = { total: zero(), knownCal: zero(), cal: 0, eaten: new Set() };
  for (const d of days) {
    for (const m of realMeals(d)) {
      const mealCal = Number.isFinite(m.cal) && m.cal > 0 ? m.cal : 0;
      out.cal += mealCal;
      if (typeof m.name !== 'string') continue;
      const matched = zero();
      for (const u of price(m.name, table).used) {
        const food = table.foods.get(u.key);
        if (!food) continue;
        out.eaten.add(food.key.toLowerCase());
        for (const k of MICRO_KEYS) {
          const v = food.micros?.[k];
          if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) continue;   // unknown: not counted, and its energy is not "known"
          out.total[k] += v * u.amount;
          matched[k] += food.macros.cal * u.amount;
        }
      }
      for (const k of MICRO_KEYS) out.knownCal[k] += Math.min(matched[k], mealCal);
    }
  }
  return out;
}
