// 6.5 app-state — merge imported days into the stored ones by date; nothing already there is overwritten
import type { Day, Exercise, Meal } from '../../0-core/0.1-data-model/index';

type Keyed = { id?: string };
const mealKey = (m: Meal) => [m.at, m.name, m.cal, m.protein, m.carb, m.fat, m.sugar, m.fiber].join('|');
const liftKey = (t: Exercise) => [t.at, t.exercise, t.variant ?? '', JSON.stringify(t.sets)].join('|');

/** Items of `extra` not already in `have`: same id when both have one, else the same content. Compared with `have` only, so two identical items in one file both come in once. */
function fresh<T>(have: T[], extra: T[], key: (x: T) => string): T[] {
  return extra.filter((x) => !have.some((y) => ((x as Keyed).id && (y as Keyed).id ? (x as Keyed).id === (y as Keyed).id : key(x) === key(y))));
}

function mergeDay(mine: Day, file: Day, conflicts: string[]) {
  const meals = fresh(mine.meals, file.meals, mealKey);
  const lifts = fresh(mine.training, file.training, liftKey);
  const note = (what: string, theirs = '') => conflicts.push(`${mine.date}: kept your ${what}${theirs ? ` (file had ${theirs})` : ''}`);
  const out: Day = { ...mine, meals: [...mine.meals, ...meals], training: [...mine.training, ...lifts] };
  if (mine.weight.lb === null) out.weight = file.weight;
  else if (file.weight.lb !== null && file.weight.lb !== mine.weight.lb) note(`weight ${mine.weight.lb}`, String(file.weight.lb));
  if (!mine.session) out.session = file.session;
  else if (file.session && file.session.name !== mine.session.name) note(`session "${mine.session.name}"`, `"${file.session.name}"`);
  if (!mine.notes) out.notes = file.notes;
  else if (file.notes && file.notes !== mine.notes) note('notes');
  if (mine.sleep.hours === null && mine.sleep.bed === null && mine.sleep.wake === null) out.sleep = file.sleep;
  if (Object.keys(mine.body).length === 0) out.body = file.body;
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
