// 6.5 app-state — merge imported days into the stored ones by date; nothing already there is overwritten
import type { Day, Exercise, Meal } from '../../0-core/0.1-data-model/index';
import { isMadeUpId } from '../../0-core/0.3-import-export/index';

type Keyed = { id?: string };
type Timed = { at: string | null };
const sameNumbers = (a: Meal, b: Meal) => a.name === b.name && [a.cal, a.protein, a.carb, a.fat, a.sugar, a.fiber].join() === [b.cal, b.protein, b.carb, b.fat, b.sugar, b.fiber].join();
/** A time only counts when both have one: "egg" with no time is the same meal as "egg" at 08:00. */
const sameTime = (a: Timed, b: Timed) => !a.at || !b.at || a.at === b.at;
const sameMeal = (a: Meal, b: Meal) => sameTime(a, b) && sameNumbers(a, b);
const sameLift = (a: Exercise, b: Exercise) => sameTime(a, b) && a.exercise === b.exercise && (a.variant ?? '') === (b.variant ?? '') && JSON.stringify(a.sets) === JSON.stringify(b.sets);

/** The items of `extra` that `have` is missing, counted: with 1 egg stored and 2 identical eggs in the file, 1 egg is new.
 *  An item matches one stored item at most. Ids match first. Only file items whose id was made up by the import (the file had none)
 *  then match by content; an item with a real id that matches nothing is another meal, exactly as syncing would treat it. */
function fresh<T>(have: T[], extra: T[], same: (a: T, b: T) => boolean): T[] {
  const pool = [...have];
  const unmatched = extra.filter((x) => {
    const i = (x as Keyed).id ? pool.findIndex((y) => (y as Keyed).id === (x as Keyed).id) : -1;
    if (i >= 0) pool.splice(i, 1);
    return i < 0;
  });
  return unmatched.filter((x) => {
    const id = (x as Keyed).id;
    if (id && !isMadeUpId(id)) return true;   // a real id that matched nothing is another item
    const i = pool.findIndex((y) => same(x, y));
    if (i >= 0) pool.splice(i, 1);
    return i < 0;
  });
}

function mergeDay(mine: Day, file: Day, conflicts: string[]) {
  const meals = fresh(mine.meals, file.meals, sameMeal);
  const lifts = fresh(mine.training, file.training, sameLift);
  const note = (what: string, theirs = '') => conflicts.push(`${mine.date}: kept your ${what}${theirs ? ` (file had ${theirs})` : ''}`);
  const out: Day = { ...mine, meals: [...mine.meals, ...meals], training: [...mine.training, ...lifts] };
  if (mine.weight.lb === null) out.weight = file.weight;
  else if (file.weight.lb !== null && file.weight.lb !== mine.weight.lb) note(`weight ${mine.weight.lb}`, String(file.weight.lb));
  if (!mine.session) out.session = file.session;
  else if (file.session && file.session.name !== mine.session.name) note(`session "${mine.session.name}"`, `"${file.session.name}"`);
  if (!mine.notes) out.notes = file.notes;
  else if (file.notes && file.notes !== mine.notes) note('notes');
  if (mine.sleep.hours === null && mine.sleep.bed === null && mine.sleep.wake === null) out.sleep = file.sleep;
  out.body = { ...mine.body };   // per measurement: yours stays, missing ones are filled from the file
  for (const [k, v] of Object.entries(file.body)) {
    if (!(k in mine.body)) out.body[k] = v;
    else if (mine.body[k] !== v) note(`${k} ${mine.body[k]}`, String(v));
  }
  const gainedWorkout = (lifts.length > 0 || (!mine.session && !!file.session)) && !mine.training.length;
  const changed = meals.length > 0 || lifts.length > 0 || JSON.stringify(out) !== JSON.stringify(mine);
  return { out, newMeals: meals.length, gainedWorkout, changed };
}

/** `changed` are the days to save (new or altered). Counts are of what really is new. */
export function mergeDays(existing: Day[], imported: Day[]) {
  const byDate = new Map(existing.map((d) => [d.date, d]));
  const touched = new Set<string>();
  const stats = { added: 0, merged: 0, newMeals: 0, newWorkouts: 0 };
  const conflicts: string[] = [];
  for (const file of imported) {
    const mine = byDate.get(file.date);
    if (!mine) { byDate.set(file.date, file); touched.add(file.date); stats.added++; stats.newMeals += file.meals.length; stats.newWorkouts += file.training.length || file.session ? 1 : 0; continue; }
    const r = mergeDay(mine, file, conflicts);
    if (r.changed) { byDate.set(file.date, r.out); if (!touched.has(file.date)) stats.merged++; touched.add(file.date); }
    stats.newMeals += r.newMeals;
    stats.newWorkouts += r.gainedWorkout ? 1 : 0;
  }
  const days = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
  return { days, changed: days.filter((d) => touched.has(d.date)), ...stats, conflicts };
}
