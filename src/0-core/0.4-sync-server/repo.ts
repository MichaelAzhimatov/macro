// 0.4 sync-server — the only SQL on user_data; shared by the HTTP routes and the 5.1 connector
import { MAX_BODY } from './body';
import type { Db } from './db';

const OWNER = 'owner'; // single owner until sharing arrives
/** A value is over the size every door allows. */
export class TooLargeError extends Error {
  constructor() { super('value too large to store (over 1 MB)'); }
}
type Row = { body: string; updated_at: string };

export async function getRow(db: Db, kind: string, key: string): Promise<{ value: unknown; updated_at: string } | undefined> {
  const [row] = await db.all<Row>('select body, updated_at from user_data where owner_id = ? and kind = ? and key = ?', [OWNER, kind, key]);
  return row && { value: JSON.parse(row.body), updated_at: row.updated_at };
}

/**
 * Conditional write: `expected` is the updated_at the caller last saw, or null to create.
 * Returns the new updated_at, or null when the row is not at that version (lost race): nothing is written then.
 * The new updated_at is always strictly newer than `expected`, so two writes in one millisecond still differ.
 */
export async function putRow(db: Db, kind: string, key: string, value: unknown, expected: string | null): Promise<string | null> {
  let updated_at = new Date().toISOString();
  if (expected && updated_at <= expected) updated_at = new Date(Date.parse(expected) + 1).toISOString();
  const body = JSON.stringify(value);
  if (new TextEncoder().encode(body).length > MAX_BODY) throw new TooLargeError(); // checked here so no door can bypass it
  const rows = expected === null
    ? await db.all('insert into user_data (owner_id, kind, key, body, updated_at) values (?, ?, ?, ?, ?) on conflict (owner_id, kind, key) do nothing returning updated_at', [OWNER, kind, key, body, updated_at])
    : await db.all('update user_data set body = ?, updated_at = ? where owner_id = ? and kind = ? and key = ? and updated_at = ? returning updated_at', [body, updated_at, OWNER, kind, key, expected]);
  return rows.length ? updated_at : null;
}

/** Stored days with from <= date <= to (inclusive), oldest first. */
export async function getDays(db: Db, from = '0000-00-00', to = '9999-99-99'): Promise<{ value: unknown[]; updated_at: string | null }> {
  const rows = await db.all<Row>(
    "select body, updated_at from user_data where owner_id = ? and kind = 'day' and key >= ? and key <= ? order by key", [OWNER, from, to]);
  return { updated_at: rows.map((r) => r.updated_at).sort().pop() ?? null, value: rows.map((r) => JSON.parse(r.body)) };
}
