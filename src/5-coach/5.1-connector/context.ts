// 5.1 connector — what every tool needs: the database, the owner's local date/time, and loaders
import type { Day, Targets } from '../../0-core/0.1-data-model';
import { stampFoods, dayOfRows, diffDay, emptyRows, DAY_TABLES, type FoodsRecord } from '../../0-core/0.2-storage-sync';
import { dayView, daysView, getRow, MergeConflictError, putRow, putRows, rowsOfDates, TooLargeError, type Db } from '../../0-core/0.4-sync-server';
import { makeTable, validateFoods, type FoodTable } from '../../1-nutrition/1.2-food-table';
import type { Composite, Food } from '../../0-core/0.1-data-model';

/** A refusal the coach should read and act on (shown as a tool error, with optional extra data). */
export class ToolError extends Error {
  constructor(message: string, readonly data: Record<string, unknown> = {}) { super(message); }
}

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

/** Days come from the row tables (the Day is only a view of one date's rows). */
export const loadDays = (db: Db, to: string, back: number): Promise<Day[]> => daysView(db, addDays(to, -back), to);
export const loadDay = (db: Db, date: string): Promise<Day> => dayView(db, date);

/**
 * Change one date the way a phone does: read its rows, show them as a Day, let `change` edit it, turn the edit back into the rows it changed
 * (revs stamped by 0.2's `diffDay`) and merge those into the tables. The server's merge is the concurrency control, so there is nothing to retry.
 */
export async function modifyDay(db: Db, date: string, change: (d: Day) => void): Promise<Day> {
  const stored = (await rowsOfDates(db, date, date)).get(date) ?? emptyRows();
  const day = dayOfRows(date, stored);
  change(day);
  const changed = diffDay(day, stored);
  try {
    for (const t of DAY_TABLES) {
      const { rejected } = changed[t].length ? await putRows(db, t, changed[t]) : { rejected: [] };
      if (rejected.length) throw new ToolError(`not saved: ${rejected[0]!.reason}`, { rejected });   // the tables refused a row: say so, never drop it silently
    }
  } catch (e) {
    if (e instanceof MergeConflictError) throw new ToolError('not saved: the log kept changing under me, try again');
    throw e;
  }
  return dayView(db, date);
}
export async function loadTargets(db: Db): Promise<Targets> {
  return ((await getRow(db, 'targets', ''))?.value as Targets | undefined) ?? DEFAULT_TARGETS;
}
async function loadFoods(db: Db): Promise<{ foods: Food[]; composites: Composite[] }> {
  return ((await getRow(db, 'foods', ''))?.value as { foods: Food[]; composites: Composite[] } | undefined) ?? { foods: [], composites: [] };
}
/** The owner's food table, keeping every food that validates (a bad entry never blocks logging). */
export async function loadTable(db: Db): Promise<FoodTable> {
  const { foods, composites } = await loadFoods(db);
  const ok = validateFoods(foods, composites);
  return makeTable(ok.foods, ok.composites);
}

/** Marks what `change` altered, so a phone merging this copy knows it is the newer edit (see 0.2 `stampFoods`). */
export type Finish<T> = (changed: T, before: T | undefined) => T;
export const stampedFoods: Finish<FoodsRecord> = (next, before) => stampFoods(next, before ?? { foods: [], composites: [], deleted: {} });

/**
 * Read the current value, apply `change`, write it only if nobody saved in between (If-Match rule); retry up to 3 times.
 * `change` runs on the freshly read value each time, so it merges with whatever landed meanwhile.
 * `finish` stamps revs on what changed, for records the phones also edit (foods).
 */
export async function modify<T>(db: Db, kind: string, key: string, empty: () => T, change: (value: T) => void, finish?: Finish<T>): Promise<T> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const row = await getRow(db, kind, key);
    const before = row ? structuredClone(row.value as T) : undefined;
    const value = (row?.value as T | undefined) ?? empty();
    change(value);
    const out = finish ? finish(value, before) : value;
    try {
      if (await putRow(db, kind, key, out, row?.updated_at ?? null)) return out;
    } catch (e) {
      if (e instanceof TooLargeError) throw new ToolError('not saved: too large (over 1 MB); remove old entries first');
      throw e;
    }
  }
  throw new ToolError('not saved: the log kept changing under me, try again');
}
