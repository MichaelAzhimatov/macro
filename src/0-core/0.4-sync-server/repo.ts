// 0.4 sync-server — the only SQL on user_data; shared by the HTTP routes and the 5.1 connector
import type { Db } from './db';

const OWNER = 'owner'; // single owner until sharing arrives
type Row = { body: string; updated_at: string };

export async function getRow(db: Db, kind: string, key: string): Promise<{ value: unknown; updated_at: string } | undefined> {
  const [row] = await db.all<Row>('select body, updated_at from user_data where owner_id = ? and kind = ? and key = ?', [OWNER, kind, key]);
  return row && { value: JSON.parse(row.body), updated_at: row.updated_at };
}

/** Stores a cleaned value (last write wins) and returns its updated_at. */
export async function putRow(db: Db, kind: string, key: string, value: unknown): Promise<string> {
  const updated_at = new Date().toISOString();
  await db.all(
    'insert into user_data (owner_id, kind, key, body, updated_at) values (?, ?, ?, ?, ?) on conflict (owner_id, kind, key) do update set body = excluded.body, updated_at = excluded.updated_at',
    [OWNER, kind, key, JSON.stringify(value), updated_at]);
  return updated_at;
}

export async function deleteRow(db: Db, kind: string, key: string): Promise<void> {
  await db.all('delete from user_data where owner_id = ? and kind = ? and key = ?', [OWNER, kind, key]);
}

/** Stored days with from <= date <= to (inclusive), oldest first. */
export async function getDays(db: Db, from = '0000-00-00', to = '9999-99-99'): Promise<{ value: unknown[]; updated_at: string | null }> {
  const rows = await db.all<Row>(
    "select body, updated_at from user_data where owner_id = ? and kind = 'day' and key >= ? and key <= ? order by key", [OWNER, from, to]);
  return { updated_at: rows.map((r) => r.updated_at).sort().pop() ?? null, value: rows.map((r) => JSON.parse(r.body)) };
}
