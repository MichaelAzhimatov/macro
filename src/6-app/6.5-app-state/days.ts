// 6.5 app-state — day changes: log or delete a meal, log a weigh-in; each re-reads the store first
import type { Day, Meal } from '../../0-core/0.1-data-model/index';
import type { Store } from '../../0-core/0.2-storage-sync/index';
import { addMeal, localDate, localTime, removeMeal, setWeight, validWeight } from './state';

export const STORAGE_FULL = 'Storage full — not saved; free space or export and clear old data';

/** `report` gets STORAGE_FULL when a save fails, and null after one succeeds. A failed save changes nothing on screen and loses nothing silently. */
export function dayActions(store: Store, now: () => Date, setDays: (days: Day[]) => void, report: (problem: string | null) => void = () => {}) {
  const commit = (r: { days: Day[]; day: Day }): boolean => {
    try { store.saveDay(r.day); } catch { report(STORAGE_FULL); return false; }
    setDays(r.days);
    report(null);
    return true;
  };
  /** True when saved; false when the phone is full (see `report`). */
  const logMeal = (meal: Meal): boolean => commit(addMeal(store.loadDays(), localDate(now()), meal));   // re-read: another tab may have saved
  /** Delete the meal at `index` of `date` if it is still `expected`; false (nothing saved) otherwise. */
  const deleteMeal = (date: string, index: number, expected: Meal): boolean => {
    const r = removeMeal(store.loadDays(), date, index, expected);
    return !!r && commit(r);
  };
  /** Save today's weigh-in; false (nothing saved) unless finite and within 50-700 lb, or when the phone is full. */
  const logWeight = (lb: number): boolean => {
    const v = validWeight(lb);
    if (v === null) return false;
    const t = now();
    return commit(setWeight(store.loadDays(), localDate(t), v, localTime(t)));
  };
  return { logMeal, deleteMeal, logWeight };
}
