// 5.1 connector — what every tool needs: the database, the owner's local date/time, and loaders
import { emptyDay, type Day, type Targets } from '../../0-core/0.1-data-model';
import { getDays, getRow, type Db } from '../../0-core/0.4-sync-server';
import { makeTable, validateFoods, type FoodTable } from '../../1-nutrition/1.2-food-table';
import type { Composite, Food } from '../../0-core/0.1-data-model';

export interface Ctx { db: Db; date: string; time: string }

/** Generic starting targets, same as the app's until onboarding (5.2) exists. */
export const DEFAULT_TARGETS: Targets = { cal: 2500, protein: 150, carb: 300, fat: 80, sugarMax: 60, fiberMin: 30 };

/** The owner's date (YYYY-MM-DD) and time (HH:MM) in an IANA zone; falls back to UTC when the zone is unknown. */
export function localNow(now: Date, tz = 'UTC'): Pick<Ctx, 'date' | 'time'> {
  const at = (zone: string) => {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
      .formatToParts(now).map((x) => [x.type, x.value]));
    return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
  };
  try { return at(tz); } catch { return at('UTC'); }
}

export const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

export async function loadDays(db: Db, to: string, back: number): Promise<Day[]> {
  return (await getDays(db, addDays(to, -back), to)).value as Day[];
}
export async function loadDay(db: Db, date: string): Promise<Day> {
  return ((await getRow(db, 'day', date))?.value as Day | undefined) ?? emptyDay(date);
}
export async function loadTargets(db: Db): Promise<Targets> {
  return ((await getRow(db, 'targets', ''))?.value as Targets | undefined) ?? DEFAULT_TARGETS;
}
export async function loadFoods(db: Db): Promise<{ foods: Food[]; composites: Composite[] }> {
  return ((await getRow(db, 'foods', ''))?.value as { foods: Food[]; composites: Composite[] } | undefined) ?? { foods: [], composites: [] };
}
/** The owner's food table, keeping every food that validates (a bad entry never blocks logging). */
export async function loadTable(db: Db): Promise<FoodTable> {
  const { foods, composites } = await loadFoods(db);
  const ok = validateFoods(foods, composites);
  return makeTable(ok.foods, ok.composites);
}
