// 0.4 sync-server — tests for the throw-away D1 probe: three checks, gated by PROBE=1, owner token and rate limit, tables always dropped
import { DatabaseSync } from 'node:sqlite';
import { expect, it } from 'vitest';
import { handle, nodeDb, type DataEnv } from './index';
import { runProbe } from './probe';

const fresh = () => { const raw = new DatabaseSync(':memory:'); return { raw, db: nodeDb(raw) }; };
const tables = (raw: DatabaseSync) => (raw.prepare("select name from sqlite_master where name like 'probe_%'").all() as { name: string }[]).map((r) => r.name);
const post = (db: ReturnType<typeof nodeDb>, env: DataEnv, token: string | null = 'tok', method = 'POST') =>
  handle(new Request('https://x.test/api/data/_probe', { method, headers: { 'cf-connecting-ip': '203.0.113.1', ...(token ? { authorization: `Bearer ${token}` } : {}) } }), db, env, {});

it('all three checks pass on node:sqlite and leave no tables behind', async () => {
  const { raw, db } = fresh();
  const r = await runProbe(db);
  expect(r).toMatchObject({ rollback: { pass: true }, returning: { pass: true }, counter: { pass: true } });
  expect(tables(raw)).toEqual([]);
});

it('two calls use different table names, and a failure still drops the tables', async () => {
  const { raw, db } = fresh();
  const seen = new Set<string>();
  const spy = { ...db, all: async <T,>(sql: string, p?: unknown[]) => { for (const m of sql.matchAll(/probe_\w+/g)) seen.add(m[0]); return db.all<T>(sql, p); } };
  await Promise.all([runProbe(spy), runProbe(spy)]);
  expect(seen.size).toBeGreaterThanOrEqual(8);   // 4 tables each, none shared
  const broken = { ...db, batch: async () => { throw new Error('boom'); } };
  const r = await runProbe(broken);
  expect(r).toMatchObject({ pass: false, returning: { pass: false }, counter: { pass: false } });
  expect(tables(raw)).toEqual([]);
});

it('a probe that sees statements commit one by one reports a failure', async () => {
  const { db } = fresh();
  const loose = { ...db, batch: async (s: Parameters<typeof db.batch>[0]) => { const out: unknown[][] = []; try { for (const x of s) out.push(await db.all(x[0], x[1])); } catch (e) { throw e; } return out; } };
  expect((await runProbe(loose)).rollback.pass).toBe(false);
});

it('the route is off without PROBE=1, needs the owner token, and counts against the rate limit', async () => {
  const { raw, db } = fresh();
  expect((await post(db, { OWNER_TOKEN: 'tok' })).status).toBe(404);
  expect((await post(db, { OWNER_TOKEN: 'tok', PROBE: '1' }, 'wrong')).status).toBe(401);
  expect((await post(db, { OWNER_TOKEN: 'tok', PROBE: '1' }, null)).status).toBe(401);
  expect((await post(db, { OWNER_TOKEN: 'tok', PROBE: '1' }, 'tok', 'GET')).status).toBe(405);
  expect((await post(db, { OWNER_TOKEN: 'tok', PROBE: '1', RL_AUTH: { limit: async () => ({ success: false }) } })).status).toBe(429);
  expect(tables(raw)).toEqual([]);
  const ok = await post(db, { OWNER_TOKEN: 'tok', PROBE: '1' });
  expect(ok.status).toBe(200);
  expect(await ok.json()).toMatchObject({ pass: true, rollback: { pass: true }, returning: { pass: true }, counter: { pass: true } });
});
