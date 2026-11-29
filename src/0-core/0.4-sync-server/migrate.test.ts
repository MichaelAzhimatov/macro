// 0.4 sync-server — the one-off move of old day records into the row tables, and the old PUT days that must keep working until it is done
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, expect, it } from 'vitest';
import { emptyDay } from '../0.1-data-model';
import { rowsOfOldDay } from '../0.2-storage-sync';
import { handle, migrateDays, nodeDb, putRow, rowsSince, type DataEnv, type Db } from './index';

const env: DataEnv = { OWNER_TOKEN: 'secret-token', APP_ORIGIN: 'https://app.test' };
let db: Db;
beforeEach(() => {
  const raw = new DatabaseSync(':memory:');
  raw.exec(readFileSync(join(__dirname, 'schema.sql'), 'utf8'));
  db = nodeDb(raw);
});
const call = (path: string, method = 'GET', body?: unknown, token: string | null = 'secret-token') =>
  handle(new Request(`https://x.test/api/data${path}`, {
    method, body: body === undefined ? undefined : JSON.stringify(body),
    headers: { 'cf-connecting-ip': '203.0.113.1', ...(token ? { authorization: `Bearer ${token}` } : {}) },
  }), db, env, {});
const json = async (r: Response) => r.json() as Promise<any>;

const oldDay = (date: string, notes: string) => ({ ...emptyDay(date), notes, meals: [{ id: `m-${date}`, rev: 0, at: '08:00', name: 'oats', cal: 100, protein: 1, carb: 1, fat: 1, sugar: 0, fiber: 0, q: 100 }] });

it('migrates old day records into the tables, keeps ids and the old rows, and is safe to repeat', async () => {
  await putRow(db, 'day', '2030-03-01', oldDay('2030-03-01', 'one'), null);
  await putRow(db, 'day', '2030-03-02', oldDay('2030-03-02', 'two'), null);
  expect(await migrateDays(db, 10)).toEqual({ migrated: 2, remaining: 0, skipped: [] });
  const meals = (await rowsSince(db, 'meals', 0, 100)).rows;
  expect(meals.map((r) => r.id)).toEqual(['m-2030-03-01', 'm-2030-03-02']);
  expect((await rowsSince(db, 'notes', 0, 100)).rows.map((r) => r.text)).toEqual(['one', 'two']);
  const seq = (await rowsSince(db, 'meals', 0, 100)).seq;
  await migrateDays(db, 10);
  expect((await rowsSince(db, 'meals', 0, 100)).seq).toBe(seq);                // nothing new was numbered
  expect(Object.keys(rowsOfOldDay(oldDay('2030-03-01', 'one')))).toContain('meals');
  expect((await db.all("select count(*) c from user_data where kind = 'day'", []))[0]).toEqual({ c: 2 });   // the old rows stay
});

it('migrates in chunks and says how many are left', async () => {
  for (const d of ['2030-03-01', '2030-03-02', '2030-03-03']) await putRow(db, 'day', d, oldDay(d, d), null);
  expect(await migrateDays(db, 2)).toEqual({ migrated: 2, remaining: 1, skipped: [] });
  expect(await migrateDays(db, 2)).toEqual({ migrated: 1, remaining: 0, skipped: [] });
  expect(await migrateDays(db, 2)).toEqual({ migrated: 0, remaining: 0, skipped: [] });
});

it('POST /migrate is owner-only, repeatable, and old PUT days works until it has finished, then says 410', async () => {
  expect((await call('/migrate', 'POST', undefined, null)).status).toBe(401);
  expect((await call('/migrate', 'GET')).status).toBe(405);
  const day = oldDay('2030-03-01', 'one');
  expect((await call('/days/2030-03-01', 'PUT', day, 'secret-token')).status).toBe(428);   // as before: needs If-None-Match
  const put = (d: object, date: string) => handle(new Request(`https://x.test/api/data/days/${date}`, { method: 'PUT', body: JSON.stringify(d), headers: { 'cf-connecting-ip': '203.0.113.1', authorization: 'Bearer secret-token', 'if-none-match': '*' } }), db, env, {});
  expect((await put(day, '2030-03-01')).status).toBe(200);                                  // before the move: works as today
  expect(await json(await call('/migrate', 'POST'))).toEqual({ migrated: 1, remaining: 0, skipped: [] });
  expect(await json(await call('/migrate', 'POST'))).toEqual({ migrated: 0, remaining: 0, skipped: [] });   // repeating is harmless
  const gone = await put(oldDay('2030-03-02', 'two'), '2030-03-02');
  expect(gone.status).toBe(410);
  expect(await json(gone)).toEqual({ error: 'moved to rows — update the app' });
  expect((await call('/days')).status).toBe(200);                                             // GET days stays as a legacy read
  expect((await json(await call('/days'))).value).toHaveLength(1);
});

const legacyPut = (date: string, body: unknown, ifMatch?: string) => handle(new Request(`https://x.test/api/data/days/${date}`, { method: 'PUT', body: JSON.stringify(body),
  headers: { 'cf-connecting-ip': '203.0.113.1', authorization: 'Bearer secret-token', ...(ifMatch ? { 'if-match': ifMatch } : { 'if-none-match': '*' }) } }), db, env, {});

it('marks the migration as under way before reading anything, so an old-style save always also goes to the rows', async () => {
  for (const d of ['2030-03-01', '2030-03-02']) await putRow(db, 'day', d, oldDay(d, d), null);
  await migrateDays(db, 1);                              // under way; one day still to move
  expect((await legacyPut('2030-03-09', oldDay('2030-03-09', 'late'))).status).toBe(200);   // later than the cursor
  expect((await rowsSince(db, 'notes', 0, 100)).rows.map((x) => x.text)).toContain('late');
  const tag = (await db.all<{ updated_at: string }>("select updated_at from user_data where kind = 'day' and key = '2030-03-01'"))[0]!.updated_at;
  expect((await legacyPut('2030-03-01', oldDay('2030-03-01', 'edited'), tag)).status).toBe(200);   // earlier than the cursor
  expect((await rowsSince(db, 'notes', 0, 100)).rows.map((x) => x.text)).toContain('edited');
});

it('writes the marker before it reads the first chunk, even when there is nothing to move', async () => {
  let atRead: number | null = null;
  const peek: Db = {
    all: async (sql, p) => {
      if (atRead === null && /kind = 'day'/.test(sql)) atRead = (await db.all("select 1 from user_data where kind = 'meta' and key = 'migrating'")).length;
      return db.all(sql, p);
    },
    batch: (st) => db.batch(st),
  };
  await migrateDays(peek, 10);
  expect(atRead).toBe(1);
});

it('counts unreadable old days as skipped, keeps reporting them, and does not finish while any are left', async () => {
  await putRow(db, 'day', '2030-03-01', oldDay('2030-03-01', 'one'), null);
  await putRow(db, 'day', '2030-03-02', { nothing: 'like a day' }, null);
  await putRow(db, 'day', '2030-03-03', 'just text', null);
  const r = await migrateDays(db, 10);
  expect(r).toEqual({ migrated: 1, remaining: 0, skipped: ['2030-03-02', '2030-03-03'] });
  expect(await migrateDays(db, 10)).toEqual({ migrated: 0, remaining: 0, skipped: ['2030-03-02', '2030-03-03'] });   // still reported, still retried
  expect((await legacyPut('2030-03-04', oldDay('2030-03-04', 'x'))).status).toBe(200);   // not 410: the move is not finished
  const call410 = await call('/days/2030-03-05', 'PUT', oldDay('2030-03-05', 'y'));
  expect(call410.status).not.toBe(410);
});

