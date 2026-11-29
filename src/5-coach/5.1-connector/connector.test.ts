// 5.1 connector — MCP tools against an in-memory sqlite, and the real OAuth library end to end
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, expect, it } from 'vitest';
import { emptyDay } from '../../0-core/0.1-data-model';
import { dayView, getRow, getRows, nodeDb, putRow, putRows, rowsSince, type Db } from '../../0-core/0.4-sync-server';
import { handleMcp, TOOLS } from './index';

const schema = readFileSync(join(__dirname, '../../0-core/0.4-sync-server/schema.sql'), 'utf8');
let db: Db;
const food = (key: string, cal: number, protein: number) =>
  ({ key, per: 'g', macros: { cal, protein, carb: 0, fat: 0, sugar: 0, fiber: 0 }, source: 'label' });
beforeEach(async () => {
  const raw = new DatabaseSync(':memory:');
  raw.exec(schema);
  db = nodeDb(raw);
  await putRow(db, 'foods', '', { foods: [food('oats', 3.8, 0.13), food('rice', 1.3, 0.027)], composites: [] }, null);
});

const ctx = () => ({ db, date: '2026-11-28', time: '09:05' });
const rpc = (method: string, params?: unknown) => ({ jsonrpc: '2.0', id: 1, method, params });
const post = (body: unknown, headers: Record<string, string> = {}) =>
  handleMcp(new Request('https://w.test/mcp', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body), headers }), TOOLS, ctx(), ['https://app.test']);
const tool = async (name: string, args: unknown = {}) => {
  const r = await (await post(rpc('tools/call', { name, arguments: args }))).json() as { result: { isError: boolean; content: { text: string }[] } };
  return { isError: r.result.isError, data: JSON.parse(r.result.content[0]!.text) as Record<string, any> };
};

it('speaks MCP: initialize, list, ping, notifications, errors', async () => {
  const init = await (await post(rpc('initialize', { protocolVersion: '2025-06-18' }))).json() as any;
  expect(init.result).toMatchObject({ protocolVersion: '2025-06-18', capabilities: { tools: {} } });
  expect(((await (await post(rpc('initialize', { protocolVersion: '1999-01-01' }))).json()) as any).result.protocolVersion).toBe('2026-07-28');
  const list = await (await post(rpc('tools/list'))).json() as any;
  expect(list.result.tools.map((t: { name: string }) => t.name)).toEqual(
    ['log_meal', 'today', 'closers', 'log_weight', 'add_food', 'review_data', 'get_lists', 'save_item']);
  expect(list.result.tools[1].annotations.readOnlyHint).toBe(true);
  expect((await post({ jsonrpc: '2.0', method: 'notifications/initialized' })).status).toBe(202);
  expect(((await (await post(rpc('nope'))).json()) as any).error.code).toBe(-32601);
  expect(((await (await post(rpc('tools/call', { name: 'rm_rf' }))).json()) as any).error.code).toBe(-32602);
  expect((await post('{bad')).status).toBe(400);
  expect((await handleMcp(new Request('https://w.test/mcp'), TOOLS, ctx(), [])).status).toBe(405);
  expect((await post(rpc('ping'), { origin: 'https://evil.test' })).status).toBe(403);
});

it('log_meal prices by table lookup and stores the meal', async () => {
  const r = await tool('log_meal', { text: '100g oats' });
  expect(r.isError).toBe(false);
  expect(r.data.logged).toMatchObject({ at: '09:05', cal: 380, q: 100 });
  expect((await dayView(db, '2026-11-28')).meals).toHaveLength(1);
  expect((await tool('log_meal', { text: '100g oats', at: '25:99' })).isError).toBe(true);
});

it('log_meal refuses unknown foods and stores nothing', async () => {
  const r = await tool('log_meal', { text: '100g oats and a mystery bar' });
  expect(r.isError).toBe(true);
  expect(r.data.unmatched.length).toBeGreaterThan(0);
  expect((await dayView(db, '2026-11-28')).meals).toEqual([]);
  expect((await rowsSince(db, 'meals', 0, 10)).rows).toEqual([]);
});

it('today reports totals, what is left and itemised share', async () => {
  await tool('log_meal', { text: '100g oats' });
  const t = (await tool('today')).data;
  expect(t.totals.cal).toBe(380);
  expect(t.remaining.cal).toBe(2500 - 380);
  expect(t.itemisedShare).toBe(100);
});

it('closers returns options built from foods in the table', async () => {
  expect((await tool('closers')).isError).toBe(false);
  await putRow(db, 'foods', '', { foods: [food('mystery', 1, 1)], composites: [] }, (await getRow(db, 'foods', ''))!.updated_at);
  expect((await tool('closers')).isError).toBe(true);
});

it('says so, and stores nothing, when the row tables refuse what a tool built', async () => {
  await tool('add_food', { food: { key: 'gold', per: 'g', macros: { cal: 1000, protein: 0, carb: 0, fat: 0, sugar: 0, fiber: 0 }, source: 'label' } });
  const r = await tool('log_meal', { text: '5000g gold' });   // 5,000,000 cal: over what a meal row may hold
  expect(r.isError).toBe(true);
  expect(r.data.error).toMatch(/not saved: bad cal/);
  expect((await dayView(db, '2026-11-28')).meals).toEqual([]);
  expect((await tool('log_weight', { lb: 40 })).isError).toBe(true);
});

it('log_weight validates and stores', async () => {
  expect((await tool('log_weight', { lb: 'heavy' })).isError).toBe(true);
  expect((await tool('log_weight', { lb: 180.5 })).data.weight).toEqual({ lb: 180.5, at: '09:05' });
});

it('add_food validates with 1.2 and keeps the existing foods', async () => {
  expect((await tool('add_food', { food: { key: 'egg', per: 'unit' } })).isError).toBe(true);
  expect((await tool('add_food', { food: food('banana', 1, 0.01) })).data.foodsInTable).toBe(3);
  expect((await tool('add_food', { food: food('oats', 4, 0.1) })).data.foodsInTable).toBe(3); // replaces by key
});

it('saves coach items through the 3.x validators and lists them', async () => {
  const bad = await tool('save_item', { kind: 'health', item: { title: 'knee' } });
  expect(bad.isError).toBe(true);
  expect((await tool('save_item', { kind: 'secrets', item: {} })).isError).toBe(true);
  const ok = await tool('save_item', { kind: 'health', item: { kind: 'injury', title: 'knee', status: 'active', start: '2026-11-01' } });
  expect(ok.data.count).toBe(1);
  expect((await tool('get_lists')).data.health).toHaveLength(1);
  expect((await tool('review_data')).isError).toBe(false);
});

it('a write that lands between its read and its write is merged, not lost', async () => {
  let raced = false;
  const racing: Db = {
    all: (sql, params) => db.all(sql, params),
    batch: async (stmts) => {
      if (!raced) { raced = true; await putRows(db, 'meals', [{ id: 'phone-1', date: '2026-11-28', rev: 0, at: '07:00', name: 'phone meal', cal: 100, protein: 1, carb: 1, fat: 1, sugar: 0, fiber: 0, q: 100 }]); }   // the phone saves the same day first
      return db.batch(stmts);
    },
  };
  const r = await handleMcp(new Request('https://w.test/mcp', { method: 'POST', body: JSON.stringify(rpc('tools/call', { name: 'log_meal', arguments: { text: '100g oats' } })) }), TOOLS, { db: racing, date: '2026-11-28', time: '09:05' }, []);
  expect(((await r.json()) as { result: { isError: boolean } }).result.isError).toBe(false);
  expect((await dayView(db, '2026-11-28')).meals.map((m) => m.name)).toEqual(['phone meal', '100g oats']);
});

it('says so when it keeps losing the race', async () => {
  const never: Db = { all: (sql, params) => db.all(sql, params), batch: async (stmts) => stmts.map(() => []) };   // no write ever lands
  const r = await handleMcp(new Request('https://w.test/mcp', { method: 'POST', body: JSON.stringify(rpc('tools/call', { name: 'log_weight', arguments: { lb: 180 } })) }), TOOLS, { db: never, date: '2026-11-28', time: '09:05' }, []);
  const res = ((await r.json()) as { result: { isError: boolean; content: { text: string }[] } }).result;
  expect(res.isError).toBe(true);
  expect(res.content[0]!.text).toContain('try again');
});

it('add_food on a food that matches after trim, case and spaces replaces it and keeps the stored spelling', async () => {
  expect((await tool('add_food', { food: food('  OATS ', 9, 0.5) })).isError).toBe(false);
  const foods = ((await getRow(db, 'foods', ''))!.value as { foods: { key: string; macros: { cal: number } }[] }).foods;
  expect(foods.filter((f) => f.key.toLowerCase().trim() === 'oats')).toEqual([expect.objectContaining({ key: 'oats', macros: expect.objectContaining({ cal: 9 }) })]);
});

it('stores only the known, validated fields of a food', async () => {
  const messy = { ...food('banana', 1, 0.01), evil: 'x'.repeat(5000), macros: { cal: 1, protein: 0.01, carb: 0, fat: 0, sugar: 0, fiber: 0, junk: 99 }, note: 'ripe' };
  expect((await tool('add_food', { food: messy })).isError).toBe(false);
  const stored = ((await getRow(db, 'foods', ''))!.value as { foods: Record<string, unknown>[] }).foods.find((f) => f.key === 'banana')!;
  expect(stored).toEqual({ key: 'banana', per: 'g', macros: { cal: 1, protein: 0.01, carb: 0, fat: 0, sugar: 0, fiber: 0 }, source: 'label', note: 'ripe', rev: 0 });
  for (const bad of [{ ...food('x', 1, 1), source: 'rumour' }, { ...food('x', 1, 1), note: 'n'.repeat(501) }, { ...food('x', 1, 1), macros: { cal: 1 } }, { ...food('k'.repeat(81), 1, 1) }])
    expect((await tool('add_food', { food: bad })).isError, JSON.stringify(bad).slice(0, 60)).toBe(true);
});

it('keeps a valid fdc_id and barcode on an added food', async () => {
  expect((await tool('add_food', { food: { ...food('skyr', 0.6, 0.1), fdc_id: 2756084, barcode: '00818290019592' } })).isError).toBe(false);
  const stored = ((await getRow(db, 'foods', ''))!.value as { foods: Record<string, unknown>[] }).foods.find((f) => f.key === 'skyr')!;
  expect(stored).toMatchObject({ fdc_id: 2756084, barcode: '00818290019592' });
  expect((await tool('add_food', { food: { ...food('bad', 1, 1), barcode: 'xx' } })).isError).toBe(true);
});

it('writes a health entry as a row, stamped like a phone edit, and refuses what the table would refuse', async () => {
  const entry = { id: 'h1', kind: 'protocol', title: 'creatine', status: 'active', start: '2026-11-01', notes: 'n' };
  expect((await tool('save_item', { kind: 'health', item: entry })).data).toMatchObject({ saved: 'h1', count: 1 });
  expect((await getRows(db, 'health_entries', ['h1'])).get('h1')).toMatchObject({ rev: 0, title: 'creatine' });
  await tool('save_item', { kind: 'health', item: entry });   // the same again: nothing changes
  expect((await getRows(db, 'health_entries', ['h1'])).get('h1')!.rev).toBe(0);
  await tool('save_item', { kind: 'health', item: { ...entry, status: 'closed' } });
  expect((await getRows(db, 'health_entries', ['h1'])).get('h1')).toMatchObject({ rev: 1, status: 'closed' });
  const big = await tool('save_item', { kind: 'health', item: { ...entry, id: 'h2', notes: 'n'.repeat(11_000) } });
  expect(big.isError).toBe(true);
  expect((await tool('get_lists')).data.health).toHaveLength(1);
});

it('counts the /mcp body in bytes and caps batches at 20', async () => {
  expect((await post('é'.repeat(60_000))).status).toBe(413); // 60k characters, 120 KB
  const ping = (n: number) => Array.from({ length: n }, (_, i) => ({ jsonrpc: '2.0', id: i, method: 'ping' }));
  expect((await post(ping(20))).status).toBe(200);
  expect((await post(ping(21))).status).toBe(400);
});
