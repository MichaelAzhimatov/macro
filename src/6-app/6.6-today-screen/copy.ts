// 6.6 today-screen — copying meals from a past day to today: each is priced again from today's foods (one truth), never copied number by number
import type { Meal } from '../../0-core/0.1-data-model/index';
import type { FoodTable } from '../../1-nutrition/1.2-food-table';
import { plainName, prepareMeal } from '../6.2-log-box/index';

const word = (u: string) => u.trim();

/** Prices each meal's text again with today's table and logs it (`log` returns false when the phone is full: stop there). Returns one line to show.
 *  A meal whose text no longer prices is not copied, and the line says which word is gone. */
export function copyToToday(meals: Meal[], table: FoodTable, now: Date, log: (m: Meal) => boolean | void): string {
  const problems: string[] = [];
  let copied = 0, full = false;
  for (const m of meals) {
    const r = prepareMeal(plainName(m.name), table, now);
    if (!('meal' in r)) { problems.push(`can't copy '${m.name}': '${r.unmatched.map(word).join("', '")}' can't be counted from your foods`); continue; }
    if (log(r.meal) === false) { full = true; break; }
    copied++;
  }
  const head = `Copied ${copied} of ${meals.length} ${meals.length === 1 ? 'meal' : 'meals'} to today.`;
  return [head, ...problems, ...(full ? ['Storage full — stopped; nothing more was saved.'] : [])].join(' ');
}
