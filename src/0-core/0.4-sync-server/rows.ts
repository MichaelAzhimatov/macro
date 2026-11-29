// 0.4 sync-server — row tables: the server merges every row it is sent with the one it holds (0.2's pickRow) and numbers each change
import { dayOfRows, DAY_TABLES, emptyRows, pickRow, TABLES, validateRow, type Row, type Rows, type Table } from '../0.2-storage-sync';
import { canon } from '../0.2-storage-sync';
import type { Day } from '../0.1-data-model';
import type { Db, Statement } from './db';

const USER = 'owner'; // single owner until sharing arrives
export const MAX_ROW = 20_000, MAX_ROWS = 500, MAX_ID = 100;   // bytes per row, rows per request, characters per id
export const isTable = (t: string): t is Table => (TABLES as readonly string[]).includes(t);   // the only thing ever put in a SQL table name

const parse = (data: string) => JSON.parse(data) as Row;
const marks = (n: number) => Array.from({ length: n }, () => '?').join(',');

/** The stored rows with these ids (and the exact text stored, for the compare-and-swap). */
async function load(db: Db, table: Table, ids: string[]): Promise<Map<string, { row: Row; data: string }>> {
  const out = new Map<string, { row: Row; data: string }>();
  for (let i = 0; i < ids.length; i += 100) {
    const part = ids.slice(i, i + 100);
    for (const r of await db.all<{ data: string }>(`select data from ${table} where user = ? and id in (${marks(part.length)})`, [USER, ...part])) out.set(parse(r.data).id, { row: parse(r.data), data: r.data });
  }
  return out;
}
export const getRows = async (db: Db, table: Table, ids: string[]) => new Map([...(await load(db, table, ids))].map(([id, x]) => [id, x.row]));

export interface Rejected { id: string; reason: string }

/** Too many writers on the same rows at once: nothing was lost, the caller may simply try again. */
export class MergeConflictError extends Error {
  constructor() { super('could not merge: too many concurrent changes'); }
}

/** One change as a transaction: bump the counter, then write the row with that number — unless the stored copy is no longer the one we merged with. */
function write(table: Table, row: Row, old: string | null): Statement[] {
  const data = JSON.stringify(row), tail = [row.date, row.rev, row.deleted ? 1 : 0, data];
  const bump: Statement = ['insert into counters (user, seq) values (?, 1) on conflict (user) do update set seq = seq + 1', [USER]];
  const seq = '(select seq from counters where user = ?)';
  return old === null
    ? [bump, [`insert into ${table} (user, id, date, rev, deleted, data, seq) values (?, ?, ?, ?, ?, ?, ${seq}) on conflict (user, id) do nothing returning id`, [USER, row.id, ...tail, USER]]]
    : [bump, [`update ${table} set date = ?, rev = ?, deleted = ?, data = ?, seq = ${seq} where user = ? and id = ? and data = ? returning id`, [...tail, USER, USER, row.id, old]]];
}

/**
 * Merge `rows` into the table by pickRow. Each row is first checked by 0.2's validator for the table (unknown fields dropped); a row that
 * fails goes to `rejected` and the rest are stored. A row that changes the stored one is numbered with the next position in the user's
 * change order; one that changes nothing is not. A row that lost a race (changed between the read and the write) is merged again.
 */
export async function putRows(db: Db, table: Table, rows: Row[]): Promise<{ seq: number; rejected: Rejected[] }> {
  const rejected: Rejected[] = [], valid: Row[] = [];
  for (const r of rows) { const v = validateRow(table, r); if ('reason' in v) rejected.push({ id: r.id, reason: v.reason }); else valid.push(v.row); }
  let todo = [...new Map(valid.map((r) => [r.id, r])).values()];   // a repeated id inside one request: the later one
  for (let attempt = 0; attempt < 4 && todo.length; attempt++) {
    const have = await load(db, table, todo.map((r) => r.id));
    const writes: { row: Row; stmts: Statement[] }[] = [];
    for (const r of todo) {
      const h = have.get(r.id), picked = h ? pickRow(h.row, r) : r;
      if (!h || canon(picked) !== canon(h.row)) writes.push({ row: r, stmts: write(table, picked, h?.data ?? null) });
    }
    if (!writes.length) { todo = []; break; }   // nothing differs from what is stored
    const results = await db.batch(writes.flatMap((w) => w.stmts));
    todo = writes.filter((_, i) => results[i * 2 + 1]!.length === 0).map((w) => w.row);   // empty result: the compare-and-swap failed, merge again
  }
  if (todo.length) throw new MergeConflictError();
  return { seq: (await db.all<{ seq: number }>('select seq from counters where user = ?', [USER]))[0]?.seq ?? 0, rejected };
}

/** Changes after `since`, oldest first, one page of at most `limit` rows and at most `maxBytes` UTF-8 bytes of row data (beyond the first row) (never fewer than one row). `seq` is where to continue:
 *  the page's last number, or the current position when it is the end. */
export async function rowsSince(db: Db, table: Table, since: number, limit: number, maxBytes = 1_000_000): Promise<{ rows: Row[]; seq: number; more: boolean }> {
  const top = (await db.all<{ seq: number }>('select seq from counters where user = ?', [USER]))[0]?.seq ?? 0;   // read first: everything up to it is committed
  const got = await db.all<{ data: string; seq: number }>(`select data, seq from ${table} where user = ? and seq > ? and seq <= ? order by seq limit ?`, [USER, since, top, limit + 1]);
  const bytes = (s: string) => new TextEncoder().encode(s).length;
  let size = 0, n = 0;
  while (n < Math.min(got.length, limit) && (n === 0 || size + bytes(got[n]!.data) <= maxBytes)) size += bytes(got[n++]!.data);
  const more = got.length > n;
  return { rows: got.slice(0, n).map((r) => parse(r.data)), seq: more ? got[n - 1]!.seq : top, more };
}

/** Every row of one table, deleted ones too, oldest change first. */
export async function allRows(db: Db, table: Table): Promise<Row[]> {
  const out: Row[] = [];
  for (let since = 0, more = true; more;) { const page = await rowsSince(db, table, since, 500); out.push(...page.rows); since = page.seq; more = page.more; }
  return out;
}

/** Every row of every table dated from..to, grouped by date: what the Day view is built from. */
export async function rowsOfDates(db: Db, from: string, to: string): Promise<Map<string, Rows>> {
  const out = new Map<string, Rows>();
  for (const t of DAY_TABLES) {
    for (const r of await db.all<{ data: string }>(`select data from ${t} where user = ? and date >= ? and date <= ? order by date, id`, [USER, from, to])) {
      const row = parse(r.data);
      (out.get(row.date) ?? out.set(row.date, emptyRows()).get(row.date)!)[t].push(row);
    }
  }
  return out;
}
export const dayView = async (db: Db, date: string): Promise<Day> => dayOfRows(date, (await rowsOfDates(db, date, date)).get(date) ?? emptyRows());
export const daysView = async (db: Db, from: string, to: string): Promise<Day[]> => [...(await rowsOfDates(db, from, to))].sort(([a], [b]) => a.localeCompare(b)).map(([date, rows]) => dayOfRows(date, rows));
