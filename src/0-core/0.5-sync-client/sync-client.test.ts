// 0.5 sync-client — tests for pushing rows, the foods/targets header contract, and failures
import { describe, it, expect } from 'vitest';
import { syncClient } from './index';
import { server, phone, day, meal, listOk, targets, TOKEN, BASE } from './test-server';
import { localStore, memoryBackend } from '../0.2-storage-sync';
import { ZERO } from '../0.1-data-model';

const food = { key: 'rice', per: 'g' as const, macros: { ...ZERO, cal: 1 }, source: 'label' as const };
const rowIds = (srv: ReturnType<typeof server>, table: string) => srv.allRows().filter(([t]) => t === table).map(([, r]) => r.id).sort();

describe('rows the server refuses', () => {
  it('are not retried, show as a problem with the reason, and the others are cleaned', async () => {
    const srv = server();
    const { store, client } = phone(srv);
    store.saveDay(day('2030-01-10', { meals: [meal('m-1', 'm-1', '08:00', 999999), meal('m-2')] }));
    expect(await client.push()).toMatchObject({ status: 'ok', pushed: 1 });
    expect(rowIds(srv, 'meals')).toEqual(['m-2']);
    expect(store.dirty()).toEqual({});
    expect(store.problems().join()).toContain('cal out of range');
    srv.calls.length = 0;
    await client.push();
    expect(srv.calls.some((c) => c.method === 'PUT')).toBe(false);
    store.acknowledgeProblems();
    expect(store.problems()).toEqual([]);
  });
});

describe('push', () => {
  it('sends the rows that changed, foods and targets, then clears them; nothing else is sent', async () => {
    const srv = server();
    const { store, client } = phone(srv);
    store.saveDay(day('2030-01-10', { notes: 'a', meals: [meal('m-1'), meal('m-2')] }));
    store.saveFoods({ foods: [food], composites: [] });
    store.saveTargets(targets);
    const r = await client.push();
    expect(r).toMatchObject({ status: 'ok', pushed: 3 + 2 });
    expect(rowIds(srv, 'meals')).toEqual(['m-1', 'm-2']);
    expect(rowIds(srv, 'notes')).toEqual(['notes-2030-01-10']);
    expect([...srv.rows.keys()].sort()).toEqual(['foods', 'targets']);
    expect(store.dirty()).toEqual({});
    expect((await client.push()).pushed).toBe(0);
  });
  it('sends only the row that was edited, with no If-Match and never a DELETE', async () => {
    const srv = server();
    const { store, client } = phone(srv);
    store.saveDay(day('2030-01-10', { meals: [meal('m-1'), meal('m-2')] }));
    await client.push();
    srv.calls.length = 0;
    store.saveDay(day('2030-01-10', { meals: [meal('m-1', 'm-1', '08:00', 999), meal('m-2')] }));
    await client.push();
    const puts = srv.calls.filter((c) => c.method === 'PUT');
    expect(puts).toHaveLength(1);
    expect(JSON.parse(puts[0]!.body!).rows.map((r: { id: string }) => r.id)).toEqual(['m-1']);
    expect(puts[0]!.headers.get('if-match')).toBeNull();
    store.deleteDay('2030-01-10');
    await client.push();
    expect(srv.calls.some((c) => c.method === 'DELETE')).toBe(false);
    expect(srv.allRows().filter(([t]) => t === 'meals').every(([, r]) => r.deleted)).toBe(true);
  });
  it('keeps a row dirty when it changed while the request was in flight', async () => {
    const srv = server();
    const { store } = phone(srv);
    store.saveDay(day('2030-01-10', { notes: 'v1' }));
    let first = true;
    const slow = (async (...a: Parameters<typeof fetch>) => { if (first) { first = false; store.saveDay(day('2030-01-10', { notes: 'v2' })); } return srv.fetch(...a); }) as typeof fetch;
    await syncClient({ baseUrl: BASE, token: TOKEN, store, fetch: slow }).push();
    expect(Object.keys(store.dirty())).toEqual(['notes:notes-2030-01-10@2030-01-10']);
  });
  it('rows are batched: a long history goes up in several requests', async () => {
    const srv = server();
    const { store, client } = phone(srv);
    store.saveDay(day('2030-01-10', { meals: Array.from({ length: 250 }, (_, i) => meal(`m-${String(i).padStart(3, '0')}`)) }));
    expect((await client.push()).pushed).toBe(250);
    expect(srv.calls.filter((c) => c.method === 'PUT')).toHaveLength(3);
  });
  it('follows the header contract for foods: create with If-None-Match: *, update with If-Match', async () => {
    const srv = server();
    const { store, client } = phone(srv);
    store.saveFoods({ foods: [food], composites: [] });
    await client.push();
    expect(srv.calls.find((c) => c.path.endsWith('/foods') && c.method === 'PUT')!.headers.get('if-none-match')).toBe('*');
    const tag = srv.rows.get('foods')!.updated_at;
    store.saveFoods({ foods: [{ ...food, macros: { ...ZERO, cal: 9 } }], composites: [] });
    await client.push();
    expect(srv.calls.filter((c) => c.path.endsWith('/foods') && c.method === 'PUT').at(-1)!.headers.get('if-match')).toBe(tag);
  });
  it('a stale foods tag gets 412: it merges the server copy in and retries, keeping both sides', async () => {
    const srv = server();
    const a = phone(srv), b = phone(srv);
    a.store.saveFoods({ foods: [food], composites: [] });
    await a.client.sync();
    await b.client.sync();
    srv.put('foods', { foods: [{ ...food, rev: 0 }, { ...food, key: 'oats', rev: 0 }], composites: [], deleted: {} });
    b.store.saveFoods({ foods: [{ ...food, key: 'eggs' }], composites: [] });
    expect((await b.client.push()).status).toBe('ok');
    expect(((srv.rows.get('foods')!.body as { foods: { key: string }[] }).foods).map((f) => f.key).sort()).toEqual(['eggs', 'oats', 'rice']);
  });
  it('gives up with a conflict status after 3 retries, and keeps the change', async () => {
    const srv = server();
    const { store, client } = phone(srv);
    store.saveFoods({ foods: [food], composites: [] });
    const always = (async (url: string, init: RequestInit) => (init.method === 'PUT' && url.endsWith('/foods') ? new Response(JSON.stringify({ error: 'changed', current: { updated_at: 'x', value: { foods: [], composites: [] } } }), { status: 412 }) : srv.fetch(url, init))) as unknown as typeof fetch;
    const r = await syncClient({ baseUrl: BASE, token: TOKEN, store, fetch: always }).push();
    expect(r).toMatchObject({ status: 'conflict', message: 'Not synced — changed elsewhere, try again' });
    expect(Object.keys(store.dirty())).toEqual(['foods']);
    void client;
  });
  it('lists are the coach\'s: the phone pulls them and never pushes', async () => {
    const srv = server();
    srv.put('list:review', [{ id: 'r1' }]);
    const { store, client } = phone(srv);
    store.saveList('review', [{ id: 'mine' }], listOk);
    await client.sync();
    expect(store.loadList('review', listOk)).toEqual([{ id: 'r1' }]);
    expect(srv.calls.some((c) => c.method === 'PUT' && c.path.includes('lists'))).toBe(false);
  });
});

describe('failures leave local data untouched and report a status', () => {
  const failing = async (srv: ReturnType<typeof server>, token = TOKEN) => {
    const { store, client } = phone(srv, token);
    store.saveDay(day('2030-01-10', { notes: 'mine' }));
    const r = await client.sync();
    expect(store.loadDays()[0]?.notes).toBe('mine');
    expect(Object.keys(store.dirty())).toEqual(['notes:notes-2030-01-10@2030-01-10']);
    return r;
  };
  it('offline', async () => expect(await failing(server({ offline: true }))).toMatchObject({ status: 'offline', message: 'Not synced — offline' }));
  it('wrong key', async () => expect(await failing(server(), 'nope')).toMatchObject({ status: 'rejected', message: 'Sync key rejected' }));
  it('server error', async () => expect(await failing(server({ status: 503 }))).toMatchObject({ status: 'error', message: 'Not synced — server error' }));
  it('never puts the token anywhere but the Authorization header', async () => {
    const srv = server({ status: 500 });
    const { store, client } = phone(srv);
    store.saveDay(day('2030-01-10'));
    const r = await client.sync();
    expect(JSON.stringify(r)).not.toContain(TOKEN);
    expect(srv.calls.every((c) => !c.path.includes(TOKEN) && !(c.body ?? '').includes(TOKEN))).toBe(true);
  });
});

describe('413 and damaged data have their own statuses', () => {
  it('a food table over the server\'s size limit says so, and keeps the data', async () => {
    const srv = server();
    const { store } = phone(srv);
    store.saveFoods({ foods: [food], composites: [] });
    const big = (async (url: string, init: RequestInit = {}) => (init.method === 'PUT' ? new Response('{}', { status: 413 }) : srv.fetch(url, init))) as unknown as typeof fetch;
    const r = await syncClient({ baseUrl: BASE, token: TOKEN, store, fetch: big }).push();
    expect(r).toMatchObject({ status: 'too-large', message: 'Not synced — your food table is too large; remove some foods' });
    expect(Object.keys(store.dirty())).toEqual(['foods']);
  });
  it('a kind with unreadable local data is not pushed until the owner acknowledges it', async () => {
    const srv = server();
    const b = memoryBackend();
    const store = localStore(b);
    store.saveDay(day('2030-01-10', { notes: 'ok' }));
    store.saveTargets(targets);
    b.setItem('macro.v2.meals.2030-01-09', '{cut off');                      // one damaged table-day on disk
    const client = syncClient({ baseUrl: BASE, token: TOKEN, store, fetch: srv.fetch });
    const r = await client.sync();
    expect(r).toMatchObject({ status: 'damaged', message: 'Not synced — some data on this phone is damaged; review it and confirm first' });
    expect([...srv.rows.keys()]).toEqual(['targets']);                      // targets are fine and went; rows were held back
    expect(srv.allRows()).toEqual([]);
    store.acknowledgeProblems();
    expect(await client.sync()).toMatchObject({ status: 'ok' });
    expect(rowIds(srv, 'notes')).toEqual(['notes-2030-01-10']);
  });
});

describe('first sync', () => {
  it('data saved before the journal existed is merged, never overwritten', async () => {
    const srv = server();
    srv.putRows('meals', [{ id: 'server', date: '2030-01-10', rev: 0, at: '08:00', name: 'server', ...ZERO, q: 100 }]);
    const b = memoryBackend();
    localStore(b).saveDay(day('2030-01-10', { meals: [meal('old')] }));
    b.removeItem('macro.v1.dirty');
    const store = localStore(b);
    await syncClient({ baseUrl: BASE, token: TOKEN, store, fetch: srv.fetch }).sync();
    expect(store.loadDays()[0]!.meals.map((m) => m.id).sort()).toEqual(['old', 'server']);
    expect(rowIds(srv, 'meals')).toEqual(['old', 'server']);
  });
});
