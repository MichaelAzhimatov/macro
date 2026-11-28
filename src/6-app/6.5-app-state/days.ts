// 6.5 app-state — day changes: log or delete a meal, log a weigh-in; each re-reads the store first
import type { Day, Meal } from '../../0-core/0.1-data-model/index';
import type { Store } from '../../0-core/0.2-storage-sync/index';
import { addMeal, localDate, localTime, removeMeal, setWeight, validWeight } from './state';

export function dayActions(store: Store, now: () => Date, setDays: (days: Day[]) => void) {
  const commit = (r: { days: Day[]; day: Day }) => { store.saveDay(r.day); setDays(r.days); };
  const logMeal = (meal: Meal) => commit(addMeal(store.loadDays(), localDate(now()), meal));   // re-read: another tab may have saved
  /** Delete the meal at `index` of `date` if it is still `expected`; false (nothing saved) otherwise. */
  const deleteMeal = (date: string, index: number, expected: Meal): boolean => {
    const r = removeMeal(store.loadDays(), date, index, expected);
    if (r) commit(r);
    return !!r;
  };
  /** Save today's weigh-in; false (nothing saved) unless finite and within 50-700 lb. */
  const logWeight = (lb: number): boolean => {
    const v = validWeight(lb);
    if (v === null) return false;
    const t = now();
    commit(setWeight(store.loadDays(), localDate(t), v, localTime(t)));
    return true;
  };
  return { logMeal, deleteMeal, logWeight };
}
