// 0.4 sync-server — row tables: the server merges every row with the one it holds (0.2's pickRow), numbers each change, and serves a cursor
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, expect, it } from 'vitest';
import { emptyDay } from '../0.1-data-model';
import { pickRow, rowsOfOldDay, TABLES, type Row } from '../0.2-storage-sync';
import { getRows, handle, migrateDays, nodeDb, putRow, putRows, rowsSince, type DataEnv, type Db } from './index';

const env: DataEnv = { OWNER_TOKEN: 'secret-token', APP_ORIGIN: 'https://app.test' };
let db: Db;
beforeEach(() => {
  const raw = new DatabaseSync(':memory:');
  raw.exec(readFileSync(join(__dirname, 'schema.sql'), 'utf8'));
  db = nodeDb(raw);
});

const call = (path: string, method = 'GET', body?: unknown, token: string | null = 'secret-token', d: Db = db) =>
  handle(new Request(`https://x.test/api/data${path}`, {
    method, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
    headers: { 'cf-connecting-ip': '203.0.113.1', ...(token ? { authorization: `Bearer ${token}` } : {}) },
  }), d, env, {});
const meal = (id: string, rev: number, extra: Record<string, unknown> = {}): Row => ({ id, date: '2030-03-01', rev, at: '08:00', name: 'oats', cal: 100, ...extra });
const json = async (r: Response) => r.json() as Promise<any>;

it('merges each row with the one it holds by pickRow, and numbers only real changes', async () => {
  await putRows(db, 'meals', [meal('a', 1), meal('b', 1)]);
  const s1 = (await rowsSince(db, 'meals', 0, 100)).seq;
  expect(s1).toBeGreaterThanOrEqual(2);
  await putRows(db, 'meals', [meal('a', 1), meal('b', 1)]);                       // the same again: nothing changed
  expect((await rowsSince(db, 'meals', 0, 100)).seq).toBe(s1);
  await putRows(db, 'meals', [meal('a', 0, { name: 'older' }), meal('b', 2, { name: 'newer' })]);   // a lower rev loses, a higher one wins
  const rows = (await rowsSince(db, 'meals', 0, 100)).rows;
  expect(rows.find((r) => r.id === 'a')!.name).toBe('oats');
  expect(rows.find((r) => r.id === 'b')!.name).toBe('newer');
  expect((await rowsSince(db, 'meals', s1, 100)).rows.map((r) => r.id)).toEqual(['b']);   // only the changed one
});

it('is the same rule as a phone: a delete wins a tie, then the larger JSON', async () => {
  await putRows(db, 'meals', [meal('a', 1)]);
  await putRows(db, 'meals', [{ ...meal('a', 1), deleted: true }]);
  expect((await getRows(db, 'meals', ['a'])).get('a')!.deleted).toBe(true);
  await putRows(db, 'meals', [meal('c', 1, { name: 'aaa' })]);
  await putRows(db, 'meals', [meal('c', 1, { name: 'zzz' })]);
  expect((await getRows(db, 'meals', ['c'])).get('c')!.name).toBe(pickRow(meal('c', 1, { name: 'aaa' }), meal('c', 1, { name: 'zzz' })).name);
});

it('serves a cursor in pages, with the position to continue from', async () => {
  await putRows(db, 'weighins', Array.from({ length: 5 }, (_, i) => ({ id: `w${i}`, date: '2030-03-01', rev: 0, lb: 170 + i })));
  const p1 = await json(await call('/rows/weighins?since=0&limit=2'));
  expect(p1.rows).toHaveLength(2);
  expect(p1.more).toBe(true);
  const p2 = await json(await call(`/rows/weighins?since=${p1.seq}&limit=2`));
  const p3 = await json(await call(`/rows/weighins?since=${p2.seq}&limit=2`));
  expect([...p1.rows, ...p2.rows, ...p3.rows].map((r) => r.id)).toEqual(['w0', 'w1', 'w2', 'w3', 'w4']);
  expect(p3.more).toBe(false);
  expect((await json(await call(`/rows/weighins?since=${p3.seq}`))).rows).toEqual([]);
});

it('PUT over HTTP merges and answers with the position; rows of other tables are separate', async () => {
  const r = await call('/rows/meals', 'PUT', { rows: [meal('a', 0)] });
  expect(r.status).toBe(200);
  expect(typeof (await json(r)).seq).toBe('number');
  expect((await json(await call('/rows/meals?since=0'))).rows.map((x: Row) => x.id)).toEqual(['a']);
  expect((await json(await call('/rows/notes?since=0'))).rows).toEqual([]);
});

it('checks the input like every other endpoint: auth, table, numbers, shape, size', async () => {
  expect((await call('/rows/meals', 'GET', undefined, null)).status).toBe(401);
  expect((await call('/rows/secrets?since=0')).status).toBe(404);
  expect((await call('/rows/constructor?since=0')).status).toBe(404);
  for (const q of ['since=-1', 'since=abc', 'limit=0', 'limit=501', 'limit=x']) expect((await call(`/rows/meals?${q}`)).status, q).toBe(400);
  for (const bad of ['{nope', 'null', '[]', '{"rows":"x"}', '{"rows":[{"id":"a"}]}', JSON.stringify({ rows: [{ ...meal('a', 0), date: 'soon' }] }),
    JSON.stringify({ rows: [{ ...meal('a', 0), rev: -1 }] }), JSON.stringify({ rows: [{ ...meal('a', 0), deleted: false }] }), JSON.stringify({ rows: [{ ...meal('x'.repeat(101), 0) }] })])
    expect((await call('/rows/meals', 'PUT', bad)).status, bad).toBe(422);
  expect((await call('/rows/meals', 'PUT', { rows: [meal('big', 0, { name: 'x'.repeat(21_000) })] })).status).toBe(413);
  expect((await call('/rows/meals', 'PUT', { rows: Array.from({ length: 501 }, (_, i) => meal(`m${i}`, 0)) })).status).toBe(413);
  expect((await call('/rows/meals', 'DELETE')).status).toBe(405);
  expect((await json(await call('/rows/meals?since=0'))).rows).toEqual([]);   // nothing from the refused requests was stored
});

it('a failure is a generic 500 with no details', async () => {
  const broken: Db = { all: async () => { throw new Error('secret table name'); }, batch: async () => { throw new Error('secret'); } };
  const r = await call('/rows/meals?since=0', 'GET', undefined, 'secret-token', broken);
  expect(r.status).toBe(500);
  expect(await r.text()).toBe('{"error":"internal error"}');
});

it('does not lose a change that lands between its read and its write', async () => {
  let raced = false;
  const racing: Db = {
    all: (sql, params) => db.all(sql, params),
    batch: async (stmts) => {
      if (!raced) { raced = true; await putRows(db, 'meals', [meal('a', 5, { name: 'phone' })]); }   // another writer gets there first
      return db.batch!(stmts);
    },
  };
  await putRows(db, 'meals', [meal('a', 1)]);
  await putRows(racing, 'meals', [meal('a', 2, { name: 'connector' })]);
  expect((await getRows(db, 'meals', ['a'])).get('a')!.name).toBe('phone');   // rev 5 beats rev 2, and the merge ran again after the clash
  const seqs = (await rowsSince(db, 'meals', 0, 100)).rows.length;
  expect(seqs).toBe(1);
});

it('numbers are never reused, so a reader that keeps its position misses nothing', async () => {
  await putRows(db, 'meals', [meal('a', 0)]);
  const first = await rowsSince(db, 'meals', 0, 100);
  await Promise.all([putRows(db, 'meals', [meal('b', 0)]), putRows(db, 'notes', [{ id: 'n', date: '2030-03-01', rev: 0, text: 'x' }]), putRows(db, 'meals', [meal('c', 0)])]);
  const after = await rowsSince(db, 'meals', first.seq, 100);
  expect(after.rows.map((r) => r.id).sort()).toEqual(['b', 'c']);
});

const oldDay = (date: string, notes: string) => ({ ...emptyDay(date), notes, meals: [{ id: `m-${date}`, rev: 0, at: '08:00', name: 'oats', cal: 100, protein: 1, carb: 1, fat: 1, sugar: 0, fiber: 0, q: 100 }] });

it('migrates old day records into the tables, keeps ids and the old rows, and is safe to repeat', async () => {
  await putRow(db, 'day', '2030-03-01', oldDay('2030-03-01', 'one'), null);
  await putRow(db, 'day', '2030-03-02', oldDay('2030-03-02', 'two'), null);
  expect(await migrateDays(db, 10)).toEqual({ migrated: 2, remaining: 0 });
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
  expect(await migrateDays(db, 2)).toEqual({ migrated: 2, remaining: 1 });
  expect(await migrateDays(db, 2)).toEqual({ migrated: 1, remaining: 0 });
  expect(await migrateDays(db, 2)).toEqual({ migrated: 0, remaining: 0 });
});

it('POST /migrate is owner-only, repeatable, and old PUT days works until it has finished, then says 410', async () => {
  expect((await call('/migrate', 'POST', undefined, null)).status).toBe(401);
  expect((await call('/migrate', 'GET')).status).toBe(405);
  const day = oldDay('2030-03-01', 'one');
  expect((await call('/days/2030-03-01', 'PUT', day, 'secret-token')).status).toBe(428);   // as before: needs If-None-Match
  const put = (d: object, date: string) => handle(new Request(`https://x.test/api/data/days/${date}`, { method: 'PUT', body: JSON.stringify(d), headers: { 'cf-connecting-ip': '203.0.113.1', authorization: 'Bearer secret-token', 'if-none-match': '*' } }), db, env, {});
  expect((await put(day, '2030-03-01')).status).toBe(200);                                  // before the move: works as today
  expect(await json(await call('/migrate', 'POST'))).toEqual({ migrated: 1, remaining: 0 });
  expect(await json(await call('/migrate', 'POST'))).toEqual({ migrated: 0, remaining: 0 });   // repeating is harmless
  const gone = await put(oldDay('2030-03-02', 'two'), '2030-03-02');
  expect(gone.status).toBe(410);
  expect(await json(gone)).toEqual({ error: 'moved to rows — update the app' });
  expect((await call('/days')).status).toBe(200);                                             // GET days stays as a legacy read
  expect((await json(await call('/days'))).value).toHaveLength(1);
});

it('an old-style day saved while a migration is under way is not missed', async () => {
  for (const d of ['2030-03-01', '2030-03-02']) await putRow(db, 'day', d, oldDay(d, d), null);
  await migrateDays(db, 1);   // cursor now at 2030-03-01, one day still to go
  const r = await handle(new Request('https://x.test/api/data/days/2030-03-01', { method: 'PUT', body: JSON.stringify(oldDay('2030-03-01', 'edited')), headers: { 'cf-connecting-ip': '203.0.113.1', authorization: 'Bearer secret-token', 'if-match': (await db.all<{ updated_at: string }>("select updated_at from user_data where kind = 'day' and key = '2030-03-01'"))[0]!.updated_at } }), db, env, {});
  expect(r.status).toBe(200);
  expect((await rowsSince(db, 'notes', 0, 100)).rows.map((x) => x.text)).toContain('edited');
});

it('has SQL for every row table 0.2 knows, so a table added later cannot be forgotten here', () => {
  const sql = readFileSync(join(__dirname, 'schema.sql'), 'utf8');
  for (const t of TABLES) {
    expect(sql, t).toContain(`create table if not exists ${t} (`);
    expect(sql, t).toContain(`create index if not exists ${t}_seq on ${t} (user, seq)`);
  }
});
