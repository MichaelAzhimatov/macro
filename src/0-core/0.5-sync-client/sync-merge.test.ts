// 0.5 sync-client — tests for pulling and merging
import { describe, it, expect } from 'vitest';
import { server, phone, day, meal, targets, TOKEN, BASE } from './test-server';
import { syncClient } from './index';
import { localStore, memoryBackend } from '../0.2-storage-sync';
import type { Day } from '../0.1-data-model';

const ids = (d: Day | undefined) => d?.meals.map((m) => m.id).sort();

describe('pull', () => {
  it('takes the last 60 days only, without marking anything dirty', async () => {
    const srv = server();
    srv.put('day:2030-01-10', day('2030-01-10', { notes: 'new' }));
    srv.put('day:2029-01-01', day('2029-01-01'));
    const { store, client } = phone(srv);
    expect(await client.pull()).toMatchObject({ status: 'ok' });
    expect(store.loadDays().map((d) => d.date)).toEqual(['2030-01-10']);
    expect(store.dirty()).toEqual({});
    expect(srv.calls[0]?.path).toContain('from=2029-11-12');
  });
  it('HEADLINE: meals logged on both sides while apart are both kept, on both sides', async () => {
    const srv = server();
    const { store, client } = phone(srv);
    store.saveDay(day('2030-01-10', { meals: [meal('1', 'breakfast')] }));
    await client.sync();
    store.saveDay(day('2030-01-10', { meals: [meal('1', 'breakfast'), meal('A', 'phone lunch', '12:00')] }));   // offline on the phone
    srv.put('day:2030-01-10', { ...(srv.rows.get('day:2030-01-10')!.body as object), meals: [meal('1', 'breakfast'), meal('B', 'connector snack', '15:00')] });
    expect(await client.sync()).toMatchObject({ status: 'ok' });
    expect(ids(store.loadDays()[0])).toEqual(['1', 'A', 'B']);
    expect(ids(srv.rows.get('day:2030-01-10')!.body as Day)).toEqual(['1', 'A', 'B']);
    expect(store.dirty()).toEqual({});
  });
  it('two identical meals stay two; a deleted meal never comes back, from either side', async () => {
    const srv = server();
    const a = phone(srv), b = phone(srv);
    a.store.saveDay(day('2030-01-10', { meals: [meal('x1', 'toast'), meal('x2', 'toast')] }));
    await a.client.sync();
    await b.client.sync();
    expect(ids(b.store.loadDays()[0])).toEqual(['x1', 'x2']);
    a.store.saveDay({ ...a.store.loadDays()[0]!, meals: [meal('x2', 'toast')], deleted: ['x1'] });
    b.store.saveDay({ ...b.store.loadDays()[0]!, notes: 'edited on b' });       // b still holds x1
    await b.client.sync();
    await a.client.sync();
    await b.client.sync();
    expect(ids(a.store.loadDays()[0])).toEqual(['x2']);
    expect(ids(b.store.loadDays()[0])).toEqual(['x2']);
    expect(b.store.loadDays()[0]!.notes).toBe('edited on b');
  });
  it('a meal logged while a sync is in flight is not lost', async () => {
    const srv = server();
    srv.put('day:2030-01-10', day('2030-01-10', { meals: [meal('s')] }));
    const store = localStore(memoryBackend());
    store.saveDay(day('2030-01-10', { meals: [meal('a')] }));
    let once = true;
    const during = (async (...a: Parameters<typeof fetch>) => {
      const r = await srv.fetch(...a);
      if (once) { once = false; store.saveDay({ ...store.loadDays()[0]!, meals: [meal('a'), meal('late')] }); }   // the user logs a meal while the reply is on its way
      return r;
    }) as typeof fetch;
    await syncClient({ baseUrl: BASE, token: TOKEN, store, fetch: during, now: () => new Date('2030-01-11T00:00:00Z') }).sync();
    expect(ids(store.loadDays()[0])).toEqual(['a', 'late', 's']);
    expect(ids(srv.rows.get('day:2030-01-10')!.body as Day)).toEqual(['a', 'late', 's']);
  });
  it('weight and other fields: the group with the higher rev wins; a blank day never erases a real one', async () => {
    const srv = server();
    const { store, client } = phone(srv);
    store.saveDay(day('2030-01-10', { weight: { lb: 170, at: null } }));
    await client.sync();
    srv.put('day:2030-01-10', { ...(srv.rows.get('day:2030-01-10')!.body as object), weight: { lb: 168, at: null }, revs: { weight: 5, sleep: 0, body: 0, session: 0, notes: 0 } });
    await client.sync();
    expect(store.loadDays()[0]!.weight.lb).toBe(168);
    store.saveDay(day('2030-01-10'));
    await client.sync();
    expect(store.loadDays()[0]!.weight.lb).toBeNull();      // an explicit clear is an edit (higher rev), not a loss
  });
  it('foods and targets are merged in and out; a newer rev wins', async () => {
    const srv = server();
    const { store, client } = phone(srv);
    store.saveTargets({ ...targets, cal: 1 });
    srv.put('targets', { ...targets, cal: 2222, rev: 7 });
    srv.put('foods', { foods: [{ key: 'a', per: 'g', macros: { cal: 1, protein: 0, carb: 0, fat: 0, sugar: 0, fiber: 0 }, source: 'label', rev: 0 }], composites: [], deleted: {} });
    await client.sync();
    expect(store.loadTargets()?.cal).toBe(2222);
    expect(store.loadFoods().foods.map((f) => f.key)).toEqual(['a']);
  });
  it('bodyAt and sites travel unchanged', async () => {
    const srv = server();
    const a = phone(srv), b = phone(srv);
    a.store.saveDay(day('2030-01-10', { body: { waist: 32 }, bodyAt: '13:30' }));
    await a.client.sync();
    await b.client.sync();
    expect(b.store.loadDays()[0]).toMatchObject({ body: { waist: 32 }, bodyAt: '13:30' });
  });
});
