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
const meal = (id: string, rev: number, extra: Record<string, unknown> = {}): Row => ({ id, date: '2030-03-01', rev, at: '08:00', name: 'oats', cal: 100, protein: 1, carb: 1, fat: 1, sugar: 0, fiber: 0, q: 100, ...extra });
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
  await putRows(db, 'weighins', Array.from({ length: 5 }, (_, i) => ({ id: `w${i}`, date: '2030-03-01', rev: 0, at: null, lb: 170 + i })));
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

it('checks the request like every other endpoint: auth, table, numbers, and a body that is not even a list of rows', async () => {
  expect((await call('/rows/meals', 'GET', undefined, null)).status).toBe(401);
  expect((await call('/rows/secrets?since=0')).status).toBe(404);
  expect((await call('/rows/constructor?since=0')).status).toBe(404);
  for (const q of ['since=-1', 'since=abc', 'limit=0', 'limit=501', 'limit=x']) expect((await call(`/rows/meals?${q}`)).status, q).toBe(400);
  for (const bad of ['{nope', 'null', '[]', '{"rows":"x"}', '{"rows":{"a":1}}']) expect((await call('/rows/meals', 'PUT', bad)).status, bad).toBe(422);
  expect((await call('/rows/meals', 'PUT', { rows: Array.from({ length: 501 }, (_, i) => meal(`m${i}`, 0)) })).status).toBe(413);
  expect((await call('/rows/meals', 'PUT', 'x'.repeat(1_000_001))).status).toBe(413);
  expect((await call('/rows/meals', 'DELETE')).status).toBe(405);
  expect((await json(await call('/rows/meals?since=0'))).rows).toEqual([]);   // nothing from the refused requests was stored
});

it('stores the good rows of a batch and names the bad ones, instead of refusing everything', async () => {
  const r = await call('/rows/meals', 'PUT', { rows: [
    meal('good', 0), { id: 'nodate', rev: 0 }, { ...meal('baddate', 0), date: 'soon' }, meal('negcal', 0, { cal: -1 }), meal('nan', 0, { name: 5 }),
    meal('big', 0, { name: 'x'.repeat(21_000) }), meal('x'.repeat(101), 0), { ...meal('del', 1_000_000), deleted: true }, meal('flag', 0, { deleted: false }), 'junk', null,
  ] });
  expect(r.status).toBe(200);
  const body = await json(r);
  expect(typeof body.seq).toBe('number');
  expect(body.rejected.map((x: { id: string }) => x.id).sort()).toEqual(['#10', '#11', 'baddate', 'big', 'flag', 'nan', 'negcal', 'nodate', 'x'.repeat(101)]);
  expect(body.rejected.find((x: { id: string }) => x.id === 'big').reason).toMatch(/20 KB/);
  expect(body.rejected.find((x: { id: string }) => x.id === 'negcal').reason).toMatch(/cal/);
  const stored = (await json(await call('/rows/meals?since=0'))).rows.map((x: Row) => x.id);
  expect(stored.sort()).toEqual(['del', 'good']);   // the tombstone (rev a million) is accepted
});

it('drops fields the table does not know', async () => {
  await call('/rows/meals', 'PUT', { rows: [meal('a', 0, { evil: '<script>', nested: { x: 1 } })] });
  expect((await json(await call('/rows/meals?since=0'))).rows[0]).toEqual(meal('a', 0));
});

it('stops a page at about 1 MB of rows, always returning at least one, and the pages add up', async () => {
  const fat = (i: number): Row => ({ id: `n${String(i).padStart(3, '0')}`, date: '2030-03-01', rev: 0, text: 'n'.repeat(9_900) });
  for (let i = 0; i < 150; i += 50) expect((await call('/rows/notes', 'PUT', { rows: Array.from({ length: 50 }, (_, j) => fat(i + j)) })).status).toBe(200);   // ~1.5 MB in all
  const p1 = await json(await call('/rows/notes?since=0&limit=500'));
  expect(p1.rows.length).toBeGreaterThan(80);
  expect(p1.rows.length).toBeLessThan(110);
  expect(p1.more).toBe(true);
  let all = [...p1.rows], seq = p1.seq, more = p1.more;
  while (more) { const p = await json(await call(`/rows/notes?since=${seq}&limit=500`)); all = [...all, ...p.rows]; seq = p.seq; more = p.more; }
  expect(all.map((x: Row) => x.id).sort()).toEqual(Array.from({ length: 150 }, (_, i) => fat(i).id));
  const tiny = await rowsSince(db, 'notes', 0, 500, 10);   // a page is never empty while rows remain
  expect(tiny.rows).toHaveLength(1);
  expect(tiny.more).toBe(true);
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

it('has SQL for every row table 0.2 knows, so a table added later cannot be forgotten here', () => {
  const sql = readFileSync(join(__dirname, 'schema.sql'), 'utf8');
  for (const t of TABLES) {
    expect(sql, t).toContain(`create table if not exists ${t} (`);
    expect(sql, t).toContain(`create index if not exists ${t}_seq on ${t} (user, seq)`);
  }
});

it('caps a page in UTF-8 bytes, not characters', async () => {
  await putRows(db, 'meals', ['a', 'b', 'c'].map((id) => meal(id, 1, { name: 'é'.repeat(100) })));
  const len = JSON.stringify((await rowsSince(db, 'meals', 0, 100)).rows[0]).length;   // characters; the bytes are 100 more
  const page = await rowsSince(db, 'meals', 0, 100, 2 * len + 50);
  expect(page.rows).toHaveLength(1);
  expect(page.more).toBe(true);
});
