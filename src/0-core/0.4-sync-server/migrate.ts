// 0.4 sync-server — the one-off move of old day records into the row tables (ids kept, old records kept, safe to repeat)
import { daysReader, rowsOfOldDay, DAY_TABLES } from '../0.2-storage-sync';
import type { Day } from '../0.1-data-model';
import type { Db } from './db';
import { getRow, putRow } from './repo';
import { putRows } from './rows';

const CURSOR = ['meta', 'migrate-cursor'] as const, DONE = ['meta', 'days-migrated'] as const, MIGRATING = ['meta', 'migrating'] as const, SKIPPED = ['meta', 'migrate-skipped'] as const;

/** True once every old day has been moved (and none was skipped): from then on the old PUT days is refused. */
export const daysMoved = async (db: Db) => (await getRow(db, ...DONE)) !== undefined;
/** True from the first migrate call: an old-style save is then always also written to the rows, so it cannot fall between chunks. */
export const migrationStarted = async (db: Db) => (await getRow(db, ...MIGRATING)) !== undefined;

/** One old day's rows, merged into the tables. False when any row was refused (it is then reported as skipped; the good rows are in). */
export async function moveDay(db: Db, day: Day): Promise<boolean> {
  const rows = rowsOfOldDay(day);
  let clean = true;
  for (const t of DAY_TABLES) if (rows[t].length) clean = (await putRows(db, t, rows[t])).rejected.length === 0 && clean;
  return clean;
}

/**
 * Moves up to `max` old days (oldest key first), then says how many remain. A day that cannot be read, or has a row the tables refuse, is
 * listed in `skipped`, retried on every call, and keeps the move from being marked done. Merging by pickRow makes a repeat harmless.
 */
export async function migrateDays(db: Db, max: number): Promise<{ migrated: number; remaining: number; skipped: string[] }> {
  if (await daysMoved(db)) return { migrated: 0, remaining: 0, skipped: [] };
  if (!(await migrationStarted(db))) await store(db, MIGRATING, true);   // before the first read
  const after = ((await getRow(db, ...CURSOR))?.value as string | undefined) ?? '';
  const tryKey = async (key: string, body: string) => { const day = daysReader(`[${body}]`).value[0]; return day ? moveDay(db, day) : false; };
  const skipped = new Set(((await getRow(db, ...SKIPPED))?.value as string[] | undefined) ?? []);
  for (const key of [...skipped]) {   // earlier skips get another go
    const row = (await db.all<{ body: string }>("select body from user_data where owner_id = 'owner' and kind = 'day' and key = ?", [key]))[0];
    if (!row || (await tryKey(key, row.body))) skipped.delete(key);
  }
  const days = await db.all<{ key: string; body: string }>("select key, body from user_data where owner_id = 'owner' and kind = 'day' and key > ? order by key limit ?", [after, max]);
  let migrated = 0;
  for (const d of days) { if (await tryKey(d.key, d.body)) migrated++; else skipped.add(d.key); }
  const last = days[days.length - 1]?.key;
  if (last) await store(db, CURSOR, last);
  await store(db, SKIPPED, [...skipped].sort());
  const remaining = (await db.all<{ c: number }>("select count(*) c from user_data where owner_id = 'owner' and kind = 'day' and key > ?", [last ?? after]))[0]!.c;
  if (remaining === 0 && skipped.size === 0) await store(db, DONE, true);
  return { migrated, remaining, skipped: [...skipped].sort() };
}

async function store(db: Db, [kind, key]: readonly [string, string], value: unknown) {
  await putRow(db, kind, key, value, (await getRow(db, kind, key))?.updated_at ?? null);
}
