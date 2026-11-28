// 0.5 sync-client — tests for pulling and merging
import { describe, it, expect } from 'vitest';
import { server, phone, day, meal, listOk, targets } from './test-server';
import type { Day } from '../0.1-data-model';

describe('body measurements travel unchanged', () => {
  it('bodyAt and sites go up and come down', async () => {
    const srv = server();
    const a = phone(srv);
    const d = day('2030-01-10', { body: { waist: 32 }, bodyAt: '13:30' });
    a.store.saveDay(d);
    await a.client.sync();
    expect((srv.rows.get('day:2030-01-10')!.body as Day).bodyAt).toBe('13:30');
    const b = phone(srv);
    await b.client.sync();
    expect(b.store.loadDays()).toEqual([d]);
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
