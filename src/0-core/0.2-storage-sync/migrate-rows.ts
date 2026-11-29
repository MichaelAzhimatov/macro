// 0.2 storage-sync — the move from whole days (the old single blob, then one key per date) to rows; the old copies are never deleted
import { dayOfRows, emptyRows, rowsOfDay, type Rows } from './day-view';
import { DAY_TABLES, mergeRows, type Row } from './rows';
import { DELETE_JUMP } from './merge';
import { daysReader, type Reader } from './readers';
import { KEY, listKeys, type Io } from './io';
import type { Backend } from './store';
import type { Day } from '../0.1-data-model';

const MIGRATED = 'macro.v2.migrated';
const OLD_DAY = /^macro\.v1\.day\.(\d{4}-\d{2}-\d{2})$/;
/** One stored day of the older layout: the text of a single Day object. */
export const oneDay: Reader<Day | undefined> = (text) => {
  const r = daysReader(`[${text}]`);
  return { value: r.value[0], errors: r.value.length ? r.errors : [...r.errors, 'unreadable day'] };
};

/** The rows of a whole old-style Day, including a tombstone for every id in its `deleted` list (those ids sit in the meal and entry tables:
 *  an id that belongs to no row is harmless, and the view lists it either way). A delete outranks every edit, as it did before. */
export function rowsOfOldDay(day: Day): Rows {
  const rows = rowsOfDay(day);
  for (const id of day.deleted) {
    rows.meals.push({ id, date: day.date, rev: DELETE_JUMP, deleted: true });
    rows.workout_entries.push({ id, date: day.date, rev: DELETE_JUMP, deleted: true });
  }
  return rows;
}

export interface RowIo { putOrKeep(t: (typeof DAY_TABLES)[number], rows: Row[]): number; rowsOf(date: string): Rows }
/** `convertDayKeys` does the whole change of the journal in one write: it drops the older "day:<date>" marks and adds the row marks that
 *  `marksFor(dates)` names. If that write fails nothing changes, so the day marks are still there for the next start. */
export interface Marker { convertDayKeys(marksFor: (dates: string[]) => string[]): void }

/** Once per start. Every old day becomes rows and merges with the rows already there, so running it again is safe. The marker is
 *  set only when every row was written; if storage is full the rows not written stay visible from memory, the problem is shown,
 *  and the next start finishes. Nothing here throws. Days that were waiting to sync (the older journal keys) become row marks. */
export function rowMigration(backend: Backend, io: Io, rs: RowIo, j: Marker) {
  let tried = false;
  return function migrate() {
    if (tried || backend.getItem(MIGRATED) !== null) return;
    tried = true;
    const byDate = new Map<string, Rows>();
    const add = (day: Day) => {
      const have = byDate.get(day.date) ?? emptyRows(), next = rowsOfOldDay(day);
      byDate.set(day.date, Object.fromEntries(DAY_TABLES.map((t) => [t, mergeRows(have[t], next[t])])) as Rows);
    };
    const blob = backend.getItem(KEY.days);
    if (blob !== null) {
      const r = daysReader(blob);
      if (r.errors.length) { try { io.aside(KEY.days); } catch { io.flag('days'); } }
      r.value.forEach(add);
    }
    for (const k of listKeys(backend)) {
      const date = OLD_DAY.exec(k)?.[1];
      const day = date ? io.load(k, oneDay, undefined) : undefined;
      if (day) add(day);
    }
    let failed = 0;
    for (const [, rows] of byDate) for (const t of DAY_TABLES) failed += rs.putOrKeep(t, rows[t]);
    try {
      j.convertDayKeys((dates) => dates.flatMap((date) => DAY_TABLES.flatMap((t) => rs.rowsOf(date)[t].map((r) => `${t}:${r.id}@${date}`))));
    } catch { failed++; }
    if (failed) {
      io.problems.set('macro.v2.migration', [`storage full — ${failed} table-days not moved yet; free space`]);
      io.flag('days');
    } else try { backend.setItem(MIGRATED, '1'); } catch { /* it will simply run again, safely */ }
  };
}
export { dayOfRows };
