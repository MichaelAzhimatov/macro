// 0.5 sync-client — tests against a fake fetch that follows the 0.4 contract over an in-memory map
import { describe, it, expect } from 'vitest';
import { syncClient } from './index';
import { localStore, memoryBackend } from '../0.2-storage-sync';
import { emptyDay, ZERO } from '../0.1-data-model';
import type { Day, Meal, Targets } from '../0.1-data-model';

const TOKEN = 'secret-token-123';
const BASE = 'https://sync.example.test';
const targets: Targets = { cal: 2000, protein: 150, carb: 200, fat: 70, sugarMax: 50, fiberMin: 28 };
const meal = (name: string, at: string | null = '08:00', cal = 100): Meal => ({ at, name, ...ZERO, cal, q: 100 });
const day = (date: string, over: Partial<Day> = {}): Day => ({ ...emptyDay(date), ...over });
const listOk = (raw: unknown) => ({ items: Array.isArray(raw) ? raw : [], errors: [] as string[] });

/** A server: kind:key -> {body, updated_at}; a clock that ticks one second per write. */
function server(opts: { offline?: boolean; status?: number } = {}) {
  const rows = new Map<string, { body: unknown; updated_at: string }>();
  let t = Date.parse('2030-01-10T00:00:00Z');
  const calls: { method: string; path: string; auth: string | null }[] = [];
  const fetch = async (url: string, init: RequestInit = {}) => {
    const u = new URL(url);
    const method = init.method ?? 'GET';
    const auth = new Headers(init.headers).get('authorization');
    calls.push({ method, path: u.pathname + u.search, auth });
    if (opts.offline) throw new TypeError('network down');
    if (auth !== `Bearer ${TOKEN}`) return new Response('{}', { status: 401 });
    if (opts.status) return new Response('{}', { status: opts.status });
    const seg = u.pathname.replace('/api/data/', '').split('/');
    const key = seg[0] === 'days' && seg[1] ? `day:${seg[1]}` : seg[0] === 'lists' ? `list:${seg[1]}` : seg[0]!;
    const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
    if (seg[0] === 'days' && !seg[1]) {
      const from = u.searchParams.get('from') ?? '';
      const days = [...rows].filter(([k]) => k.startsWith('day:') && k.slice(4) >= from).map(([, r]) => r.body);
      return json({ updated_at: null, value: days });
    }
    if (method === 'GET') { const r = rows.get(key); return r ? json({ updated_at: r.updated_at, value: r.body }) : json({ error: 'not found' }, 404); }
    if (method === 'DELETE') { rows.delete(key); return json({ deleted: key }); }
    const updated_at = new Date((t += 1000)).toISOString();
    rows.set(key, { body: JSON.parse(String(init.body)), updated_at });
    return json({ updated_at, warnings: [] });
  };
  return { rows, calls, fetch: fetch as unknown as typeof globalThis.fetch,
    put: (key: string, body: unknown) => rows.set(key, { body, updated_at: new Date((t += 1000)).toISOString() }) };
}

/** The phone's clock ticks 1 ms per reading, starts after every server write, and `at()` moves it. */
function phone(srv: ReturnType<typeof server>, token = TOKEN) {
  let ms = Date.parse('2030-01-12T00:00:00Z');
  const clock = { at: (iso: string) => { ms = Date.parse(iso); } };
  const store = localStore(memoryBackend(), () => new Date(ms++).toISOString());
  const now = () => new Date('2030-01-11T00:00:00Z');
  return { store, clock, client: syncClient({ baseUrl: BASE, token, store, fetch: srv.fetch, lists: { review: listOk }, now }) };
}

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

describe('pull and merge', () => {
  it('takes the last 60 days only, into an empty phone, without marking dirty', async () => {
    const srv = server();
    srv.put('day:2030-01-10', day('2030-01-10', { notes: 'new' }));
    srv.put('day:2029-01-01', day('2029-01-01'));
    const { store, client } = phone(srv);
    expect(await client.pull()).toMatchObject({ status: 'ok', pulled: 1 });
    expect(store.loadDays().map((d) => d.date)).toEqual(['2030-01-10']);
    expect(store.dirty()).toEqual({});
    expect(srv.calls[0]?.path).toContain('from=2029-11-12');
  });
  it('a clean local day is replaced by the server version', async () => {
    const srv = server();
    const { store, client } = phone(srv);
    store.quietly(() => store.saveDay(day('2030-01-10', { notes: 'old' })));
    srv.put('day:2030-01-10', day('2030-01-10', { notes: 'server' }));
    await client.pull();
    expect(store.loadDays()[0]?.notes).toBe('server');
  });
  it('HEADLINE: meals logged on both sides while apart are both kept, on both sides', async () => {
    const srv = server();
    const { store, client } = phone(srv);
    store.saveDay(day('2030-01-10', { meals: [meal('breakfast')] }));
    await client.sync();                                              // both have the breakfast
    store.saveDay(day('2030-01-10', { meals: [meal('breakfast'), meal('A: phone lunch', '12:00')] }));   // offline on the phone
    srv.put('day:2030-01-10', day('2030-01-10', { meals: [meal('breakfast'), meal('B: connector snack', '15:00')] })); // via the connector
    expect(await client.sync()).toMatchObject({ status: 'ok' });
    const names = (ds: Day[]) => ds[0]!.meals.map((m) => m.name).sort();
    expect(names(store.loadDays())).toEqual(['A: phone lunch', 'B: connector snack', 'breakfast']);
    expect(names([srv.rows.get('day:2030-01-10')!.body as Day])).toEqual(['A: phone lunch', 'B: connector snack', 'breakfast']);
    expect(store.dirty()).toEqual({});
  });
  it('same meal on both sides is not duplicated; the newer copy wins', async () => {
    const srv = server();
    const { store, client } = phone(srv);
    srv.put('day:2030-01-10', day('2030-01-10', { meals: [meal('x', '08:00', 100)] }));
    store.saveDay(day('2030-01-10', { meals: [meal('x', '08:00', 500)] }));   // phone edit is newer than the server's write
    await client.sync();
    expect(store.loadDays()[0]!.meals).toHaveLength(1);
    expect(store.loadDays()[0]!.meals[0]!.cal).toBe(500);
  });
  it('weight: the newer side wins; a null weight never erases a real one', async () => {
    const srv = server();
    const { store, client, clock } = phone(srv);
    clock.at('2030-01-09T00:00:00Z');
    store.saveDay(day('2030-01-10', { weight: { lb: 170, at: null } }));
    srv.put('day:2030-01-10', day('2030-01-10', { weight: { lb: 168, at: null } }));  // written after the phone's edit
    await client.sync();
    expect(store.loadDays()[0]!.weight.lb).toBe(168);
    clock.at('2030-01-20T00:00:00Z');
    store.saveDay(day('2030-01-10', { weight: { lb: null, at: null }, meals: [meal('m')] }));
    await client.sync();
    expect(store.loadDays()[0]!.weight.lb).toBe(168);
  });
  it('a locally deleted day is not resurrected by pull', async () => {
    const srv = server();
    const { store, client } = phone(srv);
    store.saveDay(day('2030-01-10'));
    await client.sync();
    store.deleteDay('2030-01-10');
    await client.sync();
    expect(store.loadDays()).toEqual([]);
    expect(srv.rows.has('day:2030-01-10')).toBe(false);
  });
  it('foods, targets and lists: newer server wins; newer local is kept and pushed', async () => {
    const srv = server();
    const { store, client, clock } = phone(srv);
    clock.at('2030-01-09T00:00:00Z');
    store.saveTargets({ ...targets, cal: 1 });          // phone edit, then the server gets a newer one
    srv.put('targets', { ...targets, cal: 2222 });
    store.saveList('review', [{ id: 'local' }], listOk); // phone edit is newer than anything on the server
    srv.rows.set('list:review', { body: [{ id: 'old' }], updated_at: '2000-01-01T00:00:00.000Z' });
    srv.put('foods', { foods: [], composites: [{ key: 'a', expands: 'b' }] });
    await client.sync();
    expect(store.loadTargets()?.cal).toBe(2222);
    expect(store.loadList('review', listOk)).toEqual([{ id: 'local' }]);
    expect(srv.rows.get('list:review')!.body).toEqual([{ id: 'local' }]);
    expect(store.loadFoods().composites).toHaveLength(1);
    expect(store.dirty()).toEqual({});
  });
});
