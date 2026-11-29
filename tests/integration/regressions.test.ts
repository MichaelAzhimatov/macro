// storage v2 — fixed (not seeded) regression tests for the A1 review findings, on my model of the server AND the real 0.4 handler
import { describe, it, expect } from 'vitest';
import { syncClient } from '../../src/0-core/0.5-sync-client';
import { localStore, memoryBackend } from '../../src/0-core/0.2-storage-sync';
import { fakeServer, type SimServer } from '../../src/0-core/0.5-sync-client/sim/servers';
import { BASE, TOKEN } from '../../src/0-core/0.5-sync-client/sim/fake-server';
import { emptyDay, ZERO, type Day } from '../../src/0-core/0.1-data-model';
import { realServer } from './real-server';

const D = '2030-03-01';
function world(make: () => SimServer) {
  const server = make();
  const fetch = (async (url: string, init: RequestInit = {}) => {
    const r = await server.handle(init.method ?? 'GET', url, new Headers(init.headers), init.body as string | undefined);
    return new Response(JSON.stringify(r.json), { status: r.status });
  }) as unknown as typeof globalThis.fetch;
  const phone = () => { const store = localStore(memoryBackend()); return { store, sync: () => syncClient({ baseUrl: BASE, token: TOKEN, store, fetch }).sync(), day: () => store.loadDays().find((d) => d.date === D) ?? emptyDay(D) }; };
  return { phone };
}
const entry = (id: string, loads: number[]) => ({ id, rev: 0, at: '18:00', exercise: 'Squat', sets: loads.map((l) => [l, 5] as [number, number]) });
const loads = (day: Day, e: string) => day.training.find((x) => x.id === e)?.sets.map((s) => s[0]) ?? [];
const ids = (day: Day, e: string) => day.training.find((x) => x.id === e)?.sets.map((s) => s[2]) ?? [];

describe.each([['fake', () => fakeServer()], ['real', () => realServer()]] as const)('A1 regressions (%s server)', (_name, make) => {
  it('P1: a set keeps its id when a set before it is deleted and another is added; every phone agrees', async () => {
    const { phone } = world(make), a = phone(), b = phone();
    a.store.saveDay({ ...emptyDay(D), training: [entry('e1', [100, 110])] });
    await a.sync(); await b.sync();
    const [s1, s2] = ids(a.day(), 'e1');
    const day = a.day(), e = day.training[0]!;
    a.store.saveDay({ ...day, training: [{ ...e, sets: [...e.sets.filter((s) => s[2] !== s1), [120, 5]] }], deleted: [...day.deleted, s1!] });
    await a.sync(); await b.sync();
    for (const p of [a, b]) { expect(loads(p.day(), 'e1')).toEqual([110, 120]); expect(ids(p.day(), 'e1')[0]).toBe(s2); expect(ids(p.day(), 'e1')).not.toContain(s1); }
  });

  it('P2: deleting an exercise hides its sets everywhere, also another phone\'s older, edited copy of them', async () => {
    const { phone } = world(make), a = phone(), b = phone();
    a.store.saveDay({ ...emptyDay(D), training: [entry('e1', [100, 110])] });
    await a.sync(); await b.sync();
    const bd = b.day(), be = bd.training[0]!;
    b.store.saveDay({ ...bd, training: [{ ...be, sets: be.sets.map((s) => [s[0] + 1, s[1], s[2]] as typeof s) }] });   // B edits both sets, offline
    const ad = a.day();
    a.store.saveDay({ ...ad, training: [], deleted: [...ad.deleted, 'e1'] });
    await a.sync(); await b.sync(); await a.sync();
    for (const p of [a, b]) expect(p.day().training).toEqual([]);
  });

  it('P2b: a set missing from an old copy is left alone, a listed set id deletes just that set, a new set after a deleted one is kept', async () => {
    const { phone } = world(make), a = phone(), b = phone();
    a.store.saveDay({ ...emptyDay(D), training: [entry('e1', [100, 110, 120])] });
    await a.sync(); await b.sync();
    const [s1, s2, s3] = ids(a.day(), 'e1');
    const bd = b.day(), be = bd.training[0]!;
    b.store.saveDay({ ...bd, training: [{ ...be, sets: be.sets.filter((s) => s[2] === s1) }] });   // a copy that lacks two sets: deletes nothing
    const ad = a.day(), ae = ad.training[0]!;
    a.store.saveDay({ ...ad, training: [{ ...ae, sets: [...ae.sets.filter((s) => s[2] !== s2), [130, 5]] }], deleted: [...ad.deleted, s2!] });
    await b.sync(); await a.sync(); await b.sync();
    for (const p of [a, b]) { expect(ids(p.day(), 'e1')).toEqual(expect.arrayContaining([s1, s3])); expect(ids(p.day(), 'e1')).not.toContain(s2); expect(loads(p.day(), 'e1')).toEqual([100, 120, 130]); }
  });

  it('P2b, old copy: a set deleted on one phone stays deleted when another phone saves its older copy with that set edited', async () => {
    const { phone } = world(make), a = phone(), b = phone();
    a.store.saveDay({ ...emptyDay(D), training: [entry('e1', [100, 110])] });
    await a.sync(); await b.sync();
    const [s1] = ids(a.day(), 'e1'), old = structuredClone(b.day());
    const ad = a.day(), ae = ad.training[0]!;
    a.store.saveDay({ ...ad, training: [{ ...ae, sets: ae.sets.filter((s) => s[2] !== s1) }], deleted: [...ad.deleted, s1!] });
    await a.sync(); await b.sync();
    const oe = old.training[0]!;
    b.store.saveDay({ ...old, training: [{ ...oe, sets: oe.sets.map((s) => (s[2] === s1 ? [999, s[1], s[2]] as typeof s : s)) }] });   // edits the deleted set on a stale screen
    await b.sync(); await a.sync();
    for (const p of [a, b]) { expect(ids(p.day(), 'e1')).not.toContain(s1); expect(loads(p.day(), 'e1')).toEqual([110]); }
  });

  it('P3: a single field is cleared only when named; a day saved without it leaves it, and a named clear wins everywhere', async () => {
    const { phone } = world(make), a = phone(), b = phone();
    a.store.saveDay({ ...emptyDay(D), weight: { lb: 180, at: '07:00' }, notes: 'n1' });
    await a.sync(); await b.sync();
    b.store.saveDay({ ...emptyDay(D), meals: [{ id: 'm1', rev: 0, at: '08:00', name: 'oats', ...ZERO, cal: 300, q: 100 }] });   // a day without the weigh-in
    await b.sync(); await a.sync();
    for (const p of [a, b]) expect(p.day().weight.lb).toBe(180);
    a.store.clearFields(D, ['weight']);
    await a.sync(); await b.sync();
    for (const p of [a, b]) { expect(p.day().weight.lb).toBeNull(); expect(p.day().notes).toBe('n1'); expect(p.day().meals).toHaveLength(1); }
  });

  it('P4: a row the server refuses is not retried, is shown with its reason, and the rest syncs', async () => {
    const { phone } = world(make), a = phone(), b = phone();
    a.store.saveDay({ ...emptyDay(D), meals: [{ id: 'big', rev: 0, at: '08:00', name: 'x', ...ZERO, cal: 2_000_000, q: 100 }, { id: 'ok', rev: 0, at: '09:00', name: 'y', ...ZERO, cal: 300, q: 100 }] });
    await a.sync();
    expect(a.store.problems().join(' ')).toMatch(/big/);
    expect(Object.keys(a.store.dirty()).some((k) => k.includes('big'))).toBe(false);   // not retried
    await b.sync();
    expect(b.day().meals.map((m) => m.id)).toEqual(['ok']);
  });
});
