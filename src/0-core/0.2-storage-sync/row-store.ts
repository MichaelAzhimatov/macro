// 0.2 storage-sync — rows on a key-value backend: one key per table and date (`macro.v2.<table>.<date>`), so damage costs one table-day
import type { Backend } from './store';
import { listKeys, type Io } from './io';
import { DAY_TABLES, TABLES, mergeRows, rowsReader, type Row, type Table } from './rows';
import type { Rows } from './day-view';

const key = (t: Table, date: string) => `macro.v2.${t}.${date}`;
const KEY_RE = new RegExp(`^macro\\.v2\\.(${TABLES.join('|')})\\.(\\d{4}-\\d{2}-\\d{2})$`);
const isDayKey = (k: string) => { const m = KEY_RE.exec(k); return !!m && (DAY_TABLES as readonly string[]).includes(m[1]!); };

export function rowStore(backend: Backend, io: Io) {
  /** Rows that could not be written because storage was full: they stay visible from memory until a later start moves them. */
  const pending = new Map<string, Row[]>();
  const load = (t: Table, date: string): Row[] => {
    const stored = io.load(key(t, date), rowsReader, [] as Row[]), waiting = pending.get(key(t, date));
    return waiting ? mergeRows(stored, waiting) : stored;
  };
  const write = (t: Table, date: string, rows: Row[]) => io.save(key(t, date), rowsReader, JSON.stringify(rows));
  return {
    load,
    rowsOf: (date: string): Rows => Object.fromEntries(DAY_TABLES.map((t) => [t, load(t, date)])) as Rows,
    /** Merge rows into what is stored. Throws if storage is full (the caller decides what that means). */
    put(t: Table, rows: Row[]) {
      const byDate = new Map<string, Row[]>();
      for (const r of rows) byDate.set(r.date, [...(byDate.get(r.date) ?? []), r]);
      for (const [date, group] of byDate) write(t, date, mergeRows(load(t, date), group));
    },
    /** Like `put`, but a full phone keeps the rows in memory instead of throwing; returns how many dates could not be written. */
    putOrKeep(t: Table, rows: Row[]): number {
      let failed = 0;
      const byDate = new Map<string, Row[]>();
      for (const r of rows) byDate.set(r.date, [...(byDate.get(r.date) ?? []), r]);
      for (const [date, group] of byDate) {
        try { write(t, date, mergeRows(load(t, date), group)); } catch { pending.set(key(t, date), mergeRows(pending.get(key(t, date)) ?? [], group)); failed++; }
      }
      return failed;
    },
    dates: (): string[] => [...new Set([...listKeys(backend), ...pending.keys()].filter(isDayKey).map((k) => KEY_RE.exec(k)?.[2]).filter((d): d is string => !!d))].sort(),
    pendingCount: () => pending.size,
    /** Every table-day key that cannot be read, for acknowledgement. */
    unreadable: (): [string, string][] => listKeys(backend).filter((k) => KEY_RE.test(k)).flatMap((k) => {
      const raw = backend.getItem(k) ?? '';
      return rowsReader(raw).errors.length ? [[k, raw] as [string, string]] : [];
    }),
  };
}
