// 0.4 sync-server — the one-off move of old day records into the row tables (ids kept, old records kept, safe to repeat)
import { daysReader, rowsOfOldDay, TABLES } from '../0.2-storage-sync';
import type { Day } from '../0.1-data-model';
import type { Db } from './db';
import { getRow, putRow } from './repo';
import { putRows } from './rows';

const CURSOR = ['meta', 'migrate-cursor'] as const, DONE = ['meta', 'days-migrated'] as const;

/** True once every old day has been moved: from then on the old PUT days is refused (nobody reads that store any more). */
export const daysMoved = async (db: Db) => (await getRow(db, ...DONE)) !== undefined;

/** Moves up to `max` old days (oldest key first), then says how many remain. Merging by pickRow makes a repeat harmless. */
export async function migrateDays(db: Db, max: number): Promise<{ migrated: number; remaining: number }> {
  if (await daysMoved(db)) return { migrated: 0, remaining: 0 };
  const after = ((await getRow(db, ...CURSOR))?.value as string | undefined) ?? '';
  const days = await db.all<{ key: string; body: string }>("select key, body from user_data where owner_id = 'owner' and kind = 'day' and key > ? order by key limit ?", [after, max]);
  for (const d of days) {
    const day = daysReader(`[${d.body}]`).value[0];
    if (day) await moveDay(db, day);
  }
  const last = days[days.length - 1]?.key;
  if (last) await store(db, CURSOR, last);
  const remaining = (await db.all<{ c: number }>("select count(*) c from user_data where owner_id = 'owner' and kind = 'day' and key > ?", [last ?? after]))[0]!.c;
  if (remaining === 0) await store(db, DONE, true);
  return { migrated: days.length, remaining };
}

/** One old day's rows, merged into the tables. */
export async function moveDay(db: Db, day: Day): Promise<void> {
  const rows = rowsOfOldDay(day);
  for (const t of TABLES) if (rows[t].length) await putRows(db, t, rows[t]);
}

async function store(db: Db, [kind, key]: readonly [string, string], value: unknown) {
  await putRow(db, kind, key, value, (await getRow(db, kind, key))?.updated_at ?? null);
}
