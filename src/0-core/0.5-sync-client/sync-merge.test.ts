// 0.5 sync-client — tests for pulling rows and merging them
import { describe, it, expect } from 'vitest';
import { server, phone, day, meal, targets, TOKEN, BASE } from './test-server';
import { syncClient } from './index';
import { localStore, memoryBackend } from '../0.2-storage-sync';
import { ZERO } from '../0.1-data-model';
import type { Day } from '../0.1-data-model';

const ids = (d: Day | undefined) => d?.meals.map((m) => m.id).sort();
const mealRow = (id: string, date: string, over: object = {}) => ({ id, date, rev: 0, at: '08:00', name: id, ...ZERO, q: 100, ...over });

describe('pull', () => {
  it('takes the whole history, however old, without marking anything dirty, and then only what changed', async () => {
    const srv = server();
    srv.putRows('notes', [{ id: 'notes-2030-01-10', date: '2030-01-10', rev: 0, text: 'new' }, { id: 'notes-2020-01-01', date: '2020-01-01', rev: 0, text: 'old' }]);
    const { store, client } = phone(srv);
    expect(await client.pull()).toMatchObject({ status: 'ok' });
    expect(store.loadDays().map((d) => d.date)).toEqual(['2020-01-01', '2030-01-10']);
    expect(store.dirty()).toEqual({});
    srv.calls.length = 0;
    srv.putRows('notes', [{ id: 'notes-2030-01-11', date: '2030-01-11', rev: 0, text: 'later' }]);
    await client.pull();
    const notes = srv.calls.find((c) => c.path.includes('/rows/notes'))!;
    expect(notes.path).toMatch(/since=[1-9]/);
    expect(store.loadDays()).toHaveLength(3);
  });
  it('HEADLINE: meals logged on both sides while apart are both kept, on both sides', async () => {
    const srv = server();
    const { store, client } = phone(srv);
    store.saveDay(day('2030-01-10', { meals: [meal('1', 'breakfast')] }));
    await client.sync();
    store.saveDay(day('2030-01-10', { meals: [meal('1', 'breakfast'), meal('A', 'phone lunch', '12:00')] }));   // offline on the phone
    srv.putRows('meals', [mealRow('B', '2030-01-10', { at: '15:00', name: 'connector snack' })]);                // via the connector
    expect(await client.sync()).toMatchObject({ status: 'ok' });
    expect(ids(store.loadDays()[0])).toEqual(['1', 'A', 'B']);
    expect(srv.allRows().filter(([t]) => t === 'meals').map(([, r]) => r.id).sort()).toEqual(['1', 'A', 'B']);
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
    srv.putRows('meals', [mealRow('s', '2030-01-10')]);
    const store = localStore(memoryBackend());
    store.saveDay(day('2030-01-10', { meals: [meal('a')] }));
    let once = true;
    const during = (async (...a: Parameters<typeof fetch>) => {
      const r = await srv.fetch(...a);
      if (once) { once = false; store.saveDay({ ...store.loadDays()[0]!, meals: [meal('a'), meal('late')] }); }   // the user logs a meal while the reply is on its way
      return r;
    }) as typeof fetch;
    await syncClient({ baseUrl: BASE, token: TOKEN, store, fetch: during }).sync();
    expect(ids(store.loadDays()[0])).toEqual(['a', 'late', 's']);
    expect(srv.allRows().filter(([t]) => t === 'meals').map(([, r]) => r.id).sort()).toEqual(['a', 'late', 's']);
  });
  it('weigh-in: the row with the higher rev wins; an explicit clear is an edit, not a loss', async () => {
    const srv = server();
    const { store, client } = phone(srv);
    store.saveDay(day('2030-01-10', { weight: { lb: 170, at: null } }));
    await client.sync();
    srv.putRows('weighins', [{ id: 'weight-2030-01-10', date: '2030-01-10', rev: 5, at: null, lb: 168 }]);
    await client.sync();
    expect(store.loadDays()[0]!.weight.lb).toBe(168);
    store.clearFields('2030-01-10', ['weight']);                         // clearing is explicit: a day saved without a weight never clears it
    await client.sync();
    expect(store.loadDays()[0]!.weight.lb).toBeNull();
    expect(srv.allRows().find(([t]) => t === 'weighins')![1].deleted).toBe(true);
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
  it('body sites, bodyAt and workout sets travel unchanged; the same exercise on two days and twice on one day collide nowhere', async () => {
    const srv = server();
    const a = phone(srv), b = phone(srv);
    const lift = (id: string, sets: [number, number][]) => ({ id, rev: 0, at: '18:00', exercise: 'Squat', sets });
    const d1 = day('2030-01-10', { body: { waist: 32 }, bodyAt: '13:30', training: [lift('e-1', [[100, 5], [110, 3]])] });
    const d2 = day('2030-01-11', { body: { waist: 31 }, bodyAt: '08:00', training: [lift('e-2', [[100, 5]]), lift('e-3', [[90, 8]])] });
    a.store.saveDay(d1);
    a.store.saveDay(d2);
    await a.client.sync();
    await b.client.sync();
    expect(b.store.loadDays()).toEqual(a.store.loadDays());
    expect(b.store.loadDays()[1]!.training.map((e) => e.sets.length)).toEqual([1, 1]);
    expect(b.store.loadDays()[0]).toMatchObject({ body: d1.body, bodyAt: '13:30' });
  });
});

describe('damage found locally is healed from the server', () => {
  it('a torn table-day is read again from the start once the phone notices, even though its cursor was ahead', async () => {
    const srv = server();
    const b = memoryBackend();
    const store = localStore(b);
    const client = syncClient({ baseUrl: BASE, token: TOKEN, store, fetch: srv.fetch });
    srv.putRows('meals', [mealRow('a', '2030-01-10'), mealRow('b', '2030-01-10')]);
    await client.sync();
    expect(store.loadDays()[0]!.meals).toHaveLength(2);
    b.setItem('macro.v2.meals.2030-01-10', '[{"id":"a"');             // torn; the cursor is already past these rows
    store.loadDays();                                                  // the app reads and notices
    store.acknowledgeProblems();
    await client.sync();
    expect(store.loadDays()[0]!.meals.map((m) => m.id).sort()).toEqual(['a', 'b']);
  });
  it('damage that is only noticed while a pull is absorbing still sends the pull back to the start', async () => {
    const srv = server();
    const b = memoryBackend();
    const store = localStore(b);
    const client = syncClient({ baseUrl: BASE, token: TOKEN, store, fetch: srv.fetch });
    srv.putRows('meals', [mealRow('a', '2030-01-10'), mealRow('b', '2030-01-10')]);
    await client.sync();
    b.setItem('macro.v2.meals.2030-01-10', '[{"id":"a"');             // torn, and nothing has read it since
    srv.putRows('meals', [mealRow('c', '2030-01-10')]);               // a new row for that same table-day arrives
    await client.sync();
    expect(store.loadDays()[0]!.meals.map((m) => m.id).sort()).toEqual(['a', 'b', 'c']);
  });
  it('when the server holds an older version than the phone (a restore from a backup), the phone sends its own back', async () => {
    const srv = server();
    const { store, client } = phone(srv);
    store.saveDay(day('2030-01-10', { meals: [meal('a', 'oats', '08:00', 100)] }));
    store.saveDay(day('2030-01-10', { meals: [meal('a', 'oats', '08:00', 300)] }));      // rev 1
    await client.sync();
    srv.forceRows('meals', [mealRow('a', '2030-01-10', { name: 'oats', cal: 100 })]);   // the server goes back to an old copy
    await client.sync();
    const onServer = srv.allRows().find(([t, r]) => t === 'meals' && r.id === 'a')![1];
    expect(onServer).toMatchObject({ cal: 300, rev: 1 });
    expect(store.loadDays()[0]!.meals[0]!.cal).toBe(300);
  });
});
