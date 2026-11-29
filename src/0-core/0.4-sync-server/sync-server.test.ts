// 0.4 sync-server — auth, routes, validation and CORS against an in-memory sqlite
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, expect, it } from 'vitest';
import { emptyDay } from '../0.1-data-model';
import { getRow, handle, nodeDb, putRow, type DataEnv, type Db } from './index';

const env: DataEnv = { OWNER_TOKEN: 'secret-token', APP_ORIGIN: 'https://app.test' };
const lists = { review: (raw: unknown) => (Array.isArray(raw) ? { items: raw, errors: [] } : { items: [], errors: ['no list'] }) };
let db: Db;
beforeEach(() => {
  const raw = new DatabaseSync(':memory:');
  raw.exec(readFileSync(join(__dirname, 'schema.sql'), 'utf8'));
  db = nodeDb(raw);
});

const call = (path: string, method = 'GET', body?: unknown, token: string | null = 'secret-token', e = env, ifMatch?: string, create = false) =>
  handle(new Request(`https://x.test/api/data${path}`, {
    method, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
    headers: { origin: 'https://app.test', 'cf-connecting-ip': '203.0.113.1', ...(token ? { authorization: `Bearer ${token}` } : {}), ...(ifMatch ? { 'if-match': ifMatch } : {}), ...(create ? { 'if-none-match': '*' } : {}) },
  }), db, e, lists);
/** PUT that follows the rule: If-None-Match: * to create, If-Match with the current updated_at to update. */
const put = async (path: string, body: unknown) => {
  const cur = await call(path);
  const tag = cur.status === 200 ? ((await cur.json()) as { updated_at: string }).updated_at : undefined;
  return call(path, 'PUT', body, 'secret-token', env, tag, tag === undefined);
};
const day = (date: string, name = 'oats') => ({ ...emptyDay(date), meals: [{ at: '08:00', name, cal: 300, protein: 20, carb: 40, fat: 5, sugar: 2, fiber: 6, q: 100 }] });

it('refuses missing, wrong and unconfigured tokens', async () => {
  expect((await call('/days', 'GET', undefined, null)).status).toBe(401);
  expect((await call('/days', 'GET', undefined, 'secret-tokex')).status).toBe(401);
  expect((await call('/days', 'GET', undefined, 'secret-token', {})).status).toBe(401);
  expect((await call('/days')).status).toBe(200);
});

it('stores a day, returns updated_at, overwrites it, lists a range', async () => {
  const first = await put('/days/2026-11-28', day('2026-11-28'));
  const { updated_at } = await first.json() as { updated_at: string };
  expect(first.status).toBe(200);
  expect(new Date(updated_at).toISOString()).toBe(updated_at);
  await put('/days/2026-11-28', day('2026-11-28', 'eggs'));
  await put('/days/2026-11-30', day('2026-11-30'));
  const one = await (await call('/days/2026-11-28')).json() as { value: { meals: { name: string }[] } };
  expect(one.value.meals[0]?.name).toBe('eggs');
  const range = await (await call('/days?from=2026-11-29')).json() as { value: { date: string }[] };
  expect(range.value.map((d) => d.date)).toEqual(['2026-11-30']);
  expect((await call('/days/2026-11-28', 'DELETE')).status).toBe(405); // deletes are tombstones inside the Day
});

it('rejects what the app could not read, and stores nothing', async () => {
  expect((await put('/days/2026-11-28', day('2026-11-27'))).status).toBe(422); // date mismatch
  expect((await put('/days/2026-11-28', '{nope')).status).toBe(422);
  expect((await put('/targets', { cal: 'lots' })).status).toBe(422);
  expect((await put('/lists/review', { not: 'a list' })).status).toBe(422);
  expect((await call('/days/2026-11-28')).status).toBe(404);
  expect((await put('/days/2026-13-45', {})).status).toBe(404);
  expect((await put('/days/2026-11-28', 'x'.repeat(1_000_001))).status).toBe(413);
});

it('round-trips foods, targets and lists; unknown lists and routes are 404', async () => {
  const targets = { cal: 2500, protein: 150, carb: 300, fat: 80, sugarMax: 60, fiberMin: 30 };
  await put('/targets', targets);
  expect(((await (await call('/targets')).json()) as { value: unknown }).value).toEqual(targets);
  await put('/foods', { foods: [], composites: [{ key: 'lunch', expands: '100g rice' }] });
  expect(((await (await call('/foods')).json()) as { value: { composites: unknown[] } }).value.composites).toHaveLength(1);
  await put('/lists/review', [{ id: 'a' }]);
  expect(((await (await call('/lists/review')).json()) as { value: unknown[] }).value).toHaveLength(1);
  expect((await call('/lists/secrets')).status).toBe(404);
  expect((await call('/other')).status).toBe(404);
  expect((await call('/foods', 'DELETE')).status).toBe(405);
});

it('answers preflight without a token, for the configured origin only', async () => {
  const r = await call('/days', 'OPTIONS', undefined, null);
  expect(r.status).toBe(204);
  expect(r.headers.get('access-control-allow-origin')).toBe('https://app.test');
  expect(r.headers.get('access-control-allow-headers')).toBe('authorization, content-type, if-match, if-none-match');
  const other = await handle(new Request('https://x.test/api/data/days', { method: 'OPTIONS', headers: { origin: 'https://evil.test' } }), db, env);
  expect(other.headers.get('access-control-allow-origin')).toBeNull();
});

it('never wipes stored foods with unreadable or empty input', async () => {
  const good = { foods: [{ key: 'oats', per: 'g', macros: { cal: 3.8, protein: 0.13, carb: 0.67, fat: 0.07, sugar: 0, fiber: 0.1 }, source: 'usda' }], composites: [] };
  expect((await put('/foods', good)).status).toBe(200);
  for (const bad of ['{nope', 'null', '{}', '[]', '{"foods":"x","composites":[]}', '{"foods":[{"key":1}],"composites":[]}'])
    expect((await put('/foods', bad)).status, bad).toBe(422);
  expect(((await (await call('/foods')).json()) as { value: { foods: unknown[] } }).value.foods).toHaveLength(1);
});

it('refuses a day sent as a list or anything but one object', async () => {
  expect((await put('/days/2026-11-28', [day('2026-11-28')])).status).toBe(422);
  expect((await put('/days/2026-11-28', 'null')).status).toBe(422);
});

it('caps the body in bytes, before and while reading', async () => {
  const big = await handle(new Request('https://x.test/api/data/foods', { method: 'PUT', body: 'x', headers: { authorization: 'Bearer secret-token', 'content-length': '1000001', 'cf-connecting-ip': '203.0.113.1' } }), db, env);
  expect(big.status).toBe(413);
  expect((await put('/foods', 'é'.repeat(600_000))).status).toBe(413); // 600k characters, 1.2 MB
});

it('treats list names as data, not object properties', async () => {
  for (const n of ['constructor', '__proto__', 'toString', 'hasOwnProperty']) {
    const r = await call(`/lists/${n}`);
    expect(r.status, n).toBe(404);
    expect(await r.text()).toBe('{"error":"not found"}');
  }
});

it('stores only the six target keys', async () => {
  await put('/targets', { cal: 2500, protein: 150, carb: 300, fat: 80, sugarMax: 60, fiberMin: 30, evil: '<script>' });
  expect(((await (await call('/targets')).json()) as { value: object }).value).not.toHaveProperty('evil');
});

it('always varies on origin and hides internal errors', async () => {
  expect((await call('/days', 'GET', undefined, null)).headers.get('vary')).toBe('origin');
  expect((await call('/nothing')).headers.get('vary')).toBe('origin');
  const broken: Db = { all: async () => { throw new Error('secret table name leaked'); }, batch: async () => { throw new Error('x'); } };
  const r = await handle(new Request('https://x.test/api/data/days', { headers: { authorization: 'Bearer secret-token', 'cf-connecting-ip': '203.0.113.1' } }), broken, env);
  expect(r.status).toBe(500);
  expect(await r.text()).toBe('{"error":"internal error"}');
});

it('decides conflicts on the server: If-None-Match to create, If-Match to update, 412 with the current row, 428', async () => {
  const d = day('2026-11-28');
  expect((await call('/days/2026-11-28', 'PUT', d)).status).toBe(428);          // neither header: refused, even when nothing is stored
  const created = await call('/days/2026-11-28', 'PUT', d, 'secret-token', env, undefined, true);
  expect(created.status).toBe(200);
  const { updated_at: v1 } = await created.json() as { updated_at: string };
  expect((await call('/days/2026-11-28', 'PUT', d)).status).toBe(428);
  const again = await call('/days/2026-11-28', 'PUT', d, 'secret-token', env, undefined, true); // create when it exists
  expect(again.status).toBe(412);
  expect(((await again.json()) as { current: { updated_at: string } }).current.updated_at).toBe(v1);
  const next = await call('/days/2026-11-28', 'PUT', day('2026-11-28', 'eggs'), 'secret-token', env, v1);
  expect(next.status).toBe(200);
  const { updated_at: v2 } = await next.json() as { updated_at: string };
  expect(v2 > v1).toBe(true);                                                   // strictly newer, even within one millisecond
  const stale = await call('/days/2026-11-28', 'PUT', day('2026-11-28', 'stale'), 'secret-token', env, v1);
  expect(stale.status).toBe(412);
  const body = await stale.json() as { current: { updated_at: string; value: { meals: { name: string }[] } } };
  expect(body.current.updated_at).toBe(v2);
  expect(body.current.value.meals[0]?.name).toBe('eggs');
  expect((await call('/days/2026-11-29', 'PUT', day('2026-11-29'), 'secret-token', env, v1)).status).toBe(412); // If-Match on a row that is gone
  expect(((await (await call('/days/2026-11-28')).json()) as { value: { meals: { name: string }[] } }).value.meals[0]?.name).toBe('eggs');
});

it('allows If-Match through CORS preflight', async () => {
  const r = await call('/days', 'OPTIONS', undefined, null);
  expect(r.headers.get('access-control-allow-headers')).toBe('authorization, content-type, if-match, if-none-match');
  expect(r.headers.get('access-control-allow-methods')).toBe('GET, PUT, POST');
});

it('refuses to store a value over 1 MB, whoever asks', async () => {
  const huge = { foods: [], composites: [], pad: 'x'.repeat(1_000_001) };
  await expect(putRow(db, 'foods', '', huge, null)).rejects.toThrow(/too large/i);
  expect(await getRow(db, 'foods', '')).toBeUndefined();
});

/** A rate limiter like Cloudflare's binding: `max` calls per key, then refuses. */
const limiter = (max: number) => { const n = new Map<string, number>(); return { limit: async ({ key }: { key: string }) => { n.set(key, (n.get(key) ?? 0) + 1); return { success: (n.get(key) ?? 0) <= max }; } }; };

/** Just enough of Workers KV: get, put (TTL recorded), delete. */
const kv = () => { const m = new Map<string, string>(); const ttl: Record<string, number> = {};
  return { ttl, get: async (k: string) => m.get(k) ?? null, put: async (k: string, v: string, o: { expirationTtl: number }) => { m.set(k, v); ttl[k] = o.expirationTtl; }, delete: async (k: string) => void m.delete(k) }; };

it('counts EVERY request against the per-address ceiling before the token is compared', async () => {
  const limited: DataEnv = { ...env, RL_AUTH: limiter(5) };
  for (let i = 0; i < 5; i++) expect((await call('/days', 'GET', undefined, 'secret-token', limited)).status).toBe(200);
  const sixth = await call('/days', 'GET', undefined, 'secret-token', limited); // even the right token is refused: a guesser cannot spot a 200
  expect(sixth.status).toBe(429);
  expect(sixth.headers.get('retry-after')).toBe('60');
  expect((await call('/days', 'GET', undefined, 'wrong', limited)).status).toBe(429); // and a wrong one looks the same
});

it('locks an address for 15 minutes after 20 failed authentications, checked before the token compare', async () => {
  const store = kv();
  const locked: DataEnv = { ...env, RL_AUTH: limiter(1000), OAUTH_KV: store };
  for (let i = 0; i < 20; i++) expect((await call('/days', 'GET', undefined, `guess${i}`, locked)).status).toBe(401);
  expect(store.ttl['datalock:203.0.113.1']).toBe(900);
  const refused = await call('/days', 'GET', undefined, 'secret-token', locked); // right token, but the address is locked
  expect(refused.status).toBe(429);
  expect(refused.headers.get('retry-after')).toBe('900');
  const other = await handle(new Request('https://x.test/api/data/days', { headers: { authorization: 'Bearer secret-token', 'cf-connecting-ip': '198.51.100.7' } }), db, locked, lists);
  expect(other.status).toBe(200); // another address is unaffected
});

it('a good login clears the failure count', async () => {
  const store = kv();
  const e: DataEnv = { ...env, RL_AUTH: limiter(1000), OAUTH_KV: store };
  for (let i = 0; i < 19; i++) await call('/days', 'GET', undefined, `guess${i}`, e);
  expect((await call('/days', 'GET', undefined, 'secret-token', e)).status).toBe(200);
  for (let i = 0; i < 19; i++) expect((await call('/days', 'GET', undefined, `again${i}`, e)).status).toBe(401); // would be locked without the reset
});

it('refuses requests that carry no client address', async () => {
  const r = await handle(new Request('https://x.test/api/data/days', { headers: { authorization: 'Bearer secret-token' } }), db, env, lists);
  expect(r.status).toBe(400);
});
