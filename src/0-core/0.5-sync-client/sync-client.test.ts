// 0.5 sync-client — tests against a fake fetch that follows the 0.4 contract over an in-memory map
import { describe, it, expect } from 'vitest';
import { syncClient } from './index';
import { server, phone, day, meal, listOk, targets, TOKEN, BASE } from './test-server';


describe('push', () => {
  it('sends dirty days, foods, targets and lists, then clears them', async () => {
    const srv = server();
    const { store, client } = phone(srv);
    store.saveDay(day('2030-01-10', { notes: 'a' }));
    store.saveFoods({ foods: [], composites: [{ key: 'x', expands: 'y' }] });
    store.saveTargets(targets);
    store.saveList('review', [{ id: 'r' }], listOk);
    const r = await client.push();
    expect(r).toMatchObject({ status: 'ok', pushed: 4 });
    expect([...srv.rows.keys()].sort()).toEqual(['day:2030-01-10', 'foods', 'list:review', 'targets']);
    expect(store.dirty()).toEqual({});
    expect((await client.push()).pushed).toBe(0);
  });
  it('pushes a local delete as DELETE', async () => {
    const srv = server();
    const { store, client } = phone(srv);
    store.saveDay(day('2030-01-10'));
    await client.push();
    store.deleteDay('2030-01-10');
    await client.push();
    expect(srv.rows.has('day:2030-01-10')).toBe(false);
    expect(srv.calls.at(-1)).toMatchObject({ method: 'DELETE' });
  });
  it('keeps an entry dirty when it changed while the request was in flight', async () => {
    const srv = server();
    const { store, client } = phone(srv);
    store.saveDay(day('2030-01-10', { notes: 'v1' }));
    const inner = srv.fetch;
    let first = true;
    const slow = (async (...a: Parameters<typeof fetch>) => { if (first) { first = false; store.saveDay(day('2030-01-10', { notes: 'v2' })); } return inner(...a); }) as typeof fetch;
    const c2 = syncClient({ baseUrl: BASE, token: TOKEN, store, fetch: slow });
    await c2.push();
    expect(Object.keys(store.dirty())).toEqual(['day:2030-01-10']);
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
    expect(srv.calls.every((c) => !c.path.includes(TOKEN))).toBe(true);
  });
});
