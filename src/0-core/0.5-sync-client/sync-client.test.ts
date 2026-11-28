// 0.5 sync-client — tests for pushing, the header contract, and failures
import { describe, it, expect } from 'vitest';
import { syncClient } from './index';
import { server, phone, day, meal, listOk, targets, TOKEN, BASE } from './test-server';
import { localStore, memoryBackend } from '../0.2-storage-sync';
import { ZERO } from '../0.1-data-model';

const food = { key: 'rice', per: 'g' as const, macros: { ...ZERO, cal: 1 }, source: 'label' as const };

describe('push', () => {
  it('sends dirty days, foods and targets, then clears them; nothing else is sent', async () => {
    const srv = server();
    const { store, client } = phone(srv);
    store.saveDay(day('2030-01-10', { notes: 'a' }));
    store.saveFoods({ foods: [food], composites: [] });
    store.saveTargets(targets);
    const r = await client.push();
    expect(r).toMatchObject({ status: 'ok', pushed: 3 });
    expect([...srv.rows.keys()].sort()).toEqual(['day:2030-01-10', 'foods', 'targets']);
    expect(store.dirty()).toEqual({});
    expect((await client.push()).pushed).toBe(0);
  });
  it('follows the header contract: create with If-None-Match: *, update with If-Match, and never DELETE', async () => {
    const srv = server();
    const { store, client } = phone(srv);
    store.saveDay(day('2030-01-10', { meals: [meal('a')] }));
    await client.push();
    expect(srv.calls[0]!.headers.get('if-none-match')).toBe('*');
    const tag = srv.rows.get('day:2030-01-10')!.updated_at;
    store.deleteDay('2030-01-10');
    await client.push();
    const put = srv.calls.at(-1)!;
    expect(put.method).toBe('PUT');
    expect(put.headers.get('if-match')).toBe(tag);
    expect(srv.calls.some((c) => c.method === 'DELETE')).toBe(false);
    expect((srv.rows.get('day:2030-01-10')!.body as { deleted: string[] }).deleted).toEqual(['a']);
  });
  it('keeps an entry dirty when it changed while the request was in flight', async () => {
    const srv = server();
    const { store } = phone(srv);
    store.saveDay(day('2030-01-10', { notes: 'v1' }));
    let first = true;
    const slow = (async (...a: Parameters<typeof fetch>) => { if (first) { first = false; store.saveDay(day('2030-01-10', { notes: 'v2' })); } return srv.fetch(...a); }) as typeof fetch;
    await syncClient({ baseUrl: BASE, token: TOKEN, store, fetch: slow }).push();
    expect(Object.keys(store.dirty())).toEqual(['day:2030-01-10']);
  });
  it('a stale tag gets 412: it merges the server copy in and retries, keeping both sides', async () => {
    const srv = server();
    const a = phone(srv), b = phone(srv);
    a.store.saveDay(day('2030-01-10', { meals: [meal('a')] }));
    await a.client.sync();
    await b.client.sync();                                              // b learns the tag
    srv.put('day:2030-01-10', { ...(srv.rows.get('day:2030-01-10')!.body as object), meals: [meal('a'), meal('c')] });   // someone else writes
    b.store.saveDay(day('2030-01-10', { meals: [meal('a'), meal('b')] }));
    const r = await b.client.push();
    expect(r.status).toBe('ok');
    const ids = (srv.rows.get('day:2030-01-10')!.body as { meals: { id: string }[] }).meals.map((m) => m.id).sort();
    expect(ids).toEqual(['a', 'b', 'c']);
  });
  it('gives up with a conflict status after 3 retries, and keeps the change', async () => {
    const srv = server();
    const { store, client } = phone(srv);
    store.saveDay(day('2030-01-10'));
    const always = (async (url: string, init: RequestInit) => (init.method === 'PUT' ? new Response(JSON.stringify({ error: 'changed', current: { updated_at: 'x', value: day('2030-01-10') } }), { status: 412 }) : srv.fetch(url, init))) as unknown as typeof fetch;
    const r = await syncClient({ baseUrl: BASE, token: TOKEN, store, fetch: always }).push();
    expect(r).toMatchObject({ status: 'conflict', message: 'Not synced — changed elsewhere, try again' });
    expect(Object.keys(store.dirty())).toEqual(['day:2030-01-10']);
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
    expect(Object.keys(store.dirty())).toEqual(['day:2030-01-10']);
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
    b.setItem('macro.v1.day.2030-01-09', '{cut off');                      // one damaged day on disk
    const client = syncClient({ baseUrl: BASE, token: TOKEN, store, fetch: srv.fetch, now: () => new Date('2030-01-11T00:00:00Z') });
    const r = await client.sync();
    expect(r).toMatchObject({ status: 'damaged', message: 'Not synced — some data on this phone is damaged; review it and confirm first' });
    expect([...srv.rows.keys()]).toEqual(['targets']);                      // targets are fine and went; days were held back
    store.acknowledgeProblems();
    expect(await client.sync()).toMatchObject({ status: 'ok' });
    expect([...srv.rows.keys()].sort()).toEqual(['day:2030-01-10', 'targets']);
  });
});

describe('first sync', () => {
  it('data saved before the journal existed is merged, never overwritten', async () => {
    const srv = server();
    srv.put('day:2030-01-10', day('2030-01-10', { meals: [meal('server')] }));
    const b = memoryBackend();
    localStore(b).saveDay(day('2030-01-10', { meals: [meal('old')] }));
    b.removeItem('macro.v1.dirty');
    const store = localStore(b);
    await syncClient({ baseUrl: BASE, token: TOKEN, store, fetch: srv.fetch, now: () => new Date('2030-01-11T00:00:00Z') }).sync();
    const ids = (d: unknown) => (d as { meals: { id: string }[] }).meals.map((m) => m.id).sort();
    expect(ids(store.loadDays()[0])).toEqual(['old', 'server']);
    expect(ids(srv.rows.get('day:2030-01-10')!.body)).toEqual(['old', 'server']);
  });
});
