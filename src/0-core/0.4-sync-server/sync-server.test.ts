// 0.4 sync-server — auth, routes, validation and CORS against an in-memory sqlite
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, expect, it } from 'vitest';
import { emptyDay } from '../0.1-data-model';
import { handle, nodeDb, type DataEnv, type Db } from './index';

const env: DataEnv = { OWNER_TOKEN: 'secret-token', APP_ORIGIN: 'https://app.test' };
const lists = { review: (raw: unknown) => (Array.isArray(raw) ? { items: raw, errors: [] } : { items: [], errors: ['no list'] }) };
let db: Db;
beforeEach(() => {
  const raw = new DatabaseSync(':memory:');
  raw.exec(readFileSync(join(__dirname, 'schema.sql'), 'utf8'));
  db = nodeDb(raw);
});

const call = (path: string, method = 'GET', body?: unknown, token: string | null = 'secret-token', e = env) =>
  handle(new Request(`https://x.test/api/data${path}`, {
    method, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
    headers: token ? { authorization: `Bearer ${token}`, origin: 'https://app.test' } : { origin: 'https://app.test' },
  }), db, e, lists);
const day = (date: string, name = 'oats') => ({ ...emptyDay(date), meals: [{ at: '08:00', name, cal: 300, protein: 20, carb: 40, fat: 5, sugar: 2, fiber: 6, q: 100 }] });

it('refuses missing, wrong and unconfigured tokens', async () => {
  expect((await call('/days', 'GET', undefined, null)).status).toBe(401);
  expect((await call('/days', 'GET', undefined, 'secret-tokex')).status).toBe(401);
  expect((await call('/days', 'GET', undefined, 'secret-token', {})).status).toBe(401);
  expect((await call('/days')).status).toBe(200);
});

it('stores a day, returns updated_at, overwrites it, lists a range, deletes it', async () => {
  const put = await call('/days/2026-11-28', 'PUT', day('2026-11-28'));
  const { updated_at } = await put.json() as { updated_at: string };
  expect(put.status).toBe(200);
  expect(new Date(updated_at).toISOString()).toBe(updated_at);
  await call('/days/2026-11-28', 'PUT', day('2026-11-28', 'eggs'));
  await call('/days/2026-11-30', 'PUT', day('2026-11-30'));
  const one = await (await call('/days/2026-11-28')).json() as { value: { meals: { name: string }[] } };
  expect(one.value.meals[0]?.name).toBe('eggs');
  const range = await (await call('/days?from=2026-11-29')).json() as { value: { date: string }[] };
  expect(range.value.map((d) => d.date)).toEqual(['2026-11-30']);
  expect((await call('/days/2026-11-28', 'DELETE')).status).toBe(200);
  expect((await call('/days/2026-11-28')).status).toBe(404);
});

it('rejects what the app could not read, and stores nothing', async () => {
  expect((await call('/days/2026-11-28', 'PUT', day('2026-11-27'))).status).toBe(422); // date mismatch
  expect((await call('/days/2026-11-28', 'PUT', '{nope')).status).toBe(422);
  expect((await call('/targets', 'PUT', { cal: 'lots' })).status).toBe(422);
  expect((await call('/lists/review', 'PUT', { not: 'a list' })).status).toBe(422);
  expect((await call('/days/2026-11-28')).status).toBe(404);
  expect((await call('/days/2026-13-45', 'PUT', {})).status).toBe(404);
  expect((await call('/days/2026-11-28', 'PUT', 'x'.repeat(1_000_001))).status).toBe(413);
});

it('round-trips foods, targets and lists; unknown lists and routes are 404', async () => {
  const targets = { cal: 2500, protein: 150, carb: 300, fat: 80, sugarMax: 60, fiberMin: 30 };
  await call('/targets', 'PUT', targets);
  expect(((await (await call('/targets')).json()) as { value: unknown }).value).toEqual(targets);
  await call('/foods', 'PUT', { foods: [], composites: [{ key: 'lunch', expands: '100g rice' }] });
  expect(((await (await call('/foods')).json()) as { value: { composites: unknown[] } }).value.composites).toHaveLength(1);
  await call('/lists/review', 'PUT', [{ id: 'a' }]);
  expect(((await (await call('/lists/review')).json()) as { value: unknown[] }).value).toHaveLength(1);
  expect((await call('/lists/secrets')).status).toBe(404);
  expect((await call('/other')).status).toBe(404);
  expect((await call('/foods', 'DELETE')).status).toBe(405);
});

it('answers preflight without a token, for the configured origin only', async () => {
  const r = await call('/days', 'OPTIONS', undefined, null);
  expect(r.status).toBe(204);
  expect(r.headers.get('access-control-allow-origin')).toBe('https://app.test');
  expect(r.headers.get('access-control-allow-headers')).toBe('authorization, content-type');
  const other = await handle(new Request('https://x.test/api/data/days', { method: 'OPTIONS', headers: { origin: 'https://evil.test' } }), db, env);
  expect(other.headers.get('access-control-allow-origin')).toBeNull();
});

it('never wipes stored foods with unreadable or empty input', async () => {
  const good = { foods: [{ key: 'oats', per: 'g', macros: { cal: 3.8, protein: 0.13, carb: 0.67, fat: 0.07, sugar: 0, fiber: 0.1 }, source: 'usda' }], composites: [] };
  expect((await call('/foods', 'PUT', good)).status).toBe(200);
  for (const bad of ['{nope', 'null', '{}', '[]', '{"foods":"x","composites":[]}', '{"foods":[{"key":1}],"composites":[]}'])
    expect((await call('/foods', 'PUT', bad)).status, bad).toBe(422);
  expect(((await (await call('/foods')).json()) as { value: { foods: unknown[] } }).value.foods).toHaveLength(1);
});

it('refuses a day sent as a list or anything but one object', async () => {
  expect((await call('/days/2026-11-28', 'PUT', [day('2026-11-28')])).status).toBe(422);
  expect((await call('/days/2026-11-28', 'PUT', 'null')).status).toBe(422);
});

it('caps the body in bytes, before and while reading', async () => {
  const big = await handle(new Request('https://x.test/api/data/foods', { method: 'PUT', body: 'x', headers: { authorization: 'Bearer secret-token', 'content-length': '1000001' } }), db, env);
  expect(big.status).toBe(413);
  expect((await call('/foods', 'PUT', 'é'.repeat(600_000))).status).toBe(413); // 600k characters, 1.2 MB
});

it('treats list names as data, not object properties', async () => {
  for (const n of ['constructor', '__proto__', 'toString', 'hasOwnProperty']) {
    const r = await call(`/lists/${n}`);
    expect(r.status, n).toBe(404);
    expect(await r.text()).toBe('{"error":"not found"}');
  }
});

it('stores only the six target keys', async () => {
  await call('/targets', 'PUT', { cal: 2500, protein: 150, carb: 300, fat: 80, sugarMax: 60, fiberMin: 30, evil: '<script>' });
  expect(((await (await call('/targets')).json()) as { value: object }).value).not.toHaveProperty('evil');
});

it('always varies on origin and hides internal errors', async () => {
  expect((await call('/days', 'GET', undefined, null)).headers.get('vary')).toBe('origin');
  expect((await call('/nothing')).headers.get('vary')).toBe('origin');
  const broken: Db = { all: async () => { throw new Error('secret table name leaked'); } };
  const r = await handle(new Request('https://x.test/api/data/days', { headers: { authorization: 'Bearer secret-token' } }), broken, env);
  expect(r.status).toBe(500);
  expect(await r.text()).toBe('{"error":"internal error"}');
});
