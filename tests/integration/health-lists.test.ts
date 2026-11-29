// 5.1 integration — health data a phone owns (labs, context, entries, routines ...) and the server: they sync both ways as row tables
import { describe, expect, it } from 'vitest';
import { syncClient } from '../../src/0-core/0.5-sync-client';
import { localStore, memoryBackend } from '../../src/0-core/0.2-storage-sync';
import { realServer } from './real-server';
import { BASE, TOKEN } from '../../src/0-core/0.5-sync-client/sim/fake-server';
import { TOOLS } from '../../src/5-coach/5.1-connector';

const any = <T>(raw: unknown) => ({ items: (Array.isArray(raw) ? raw : []) as T[], errors: [] as string[] });
function setup() {
  const server = realServer();
  const fetch = (async (url: string, init: RequestInit = {}) => {
    const r = await server.handle(init.method ?? 'GET', url, new Headers(init.headers), init.body as string | undefined);
    return new Response(JSON.stringify(r.json), { status: r.status });
  }) as unknown as typeof globalThis.fetch;
  const phone = () => { const store = localStore(memoryBackend()); return { store, client: syncClient({ baseUrl: BASE, token: TOKEN, store, fetch }) }; };
  return { server, phone };
}
const lab = (id: string, value: number) => ({ id, test: 'ferritin', value, unit: 'ng/mL', date: '2030-02-01', note: '' });
const injury = (id: string, title = 'knee') => ({ id, kind: 'injury', title, status: 'active', start: '2030-01-01', notes: '', joint: 'knee' });

describe('labs, context, routines, health entries sync as rows', () => {
  it('a lab added on one phone reaches the other, and an edit on each of two different labs both survive', async () => {
    const { phone } = setup(), a = phone(), b = phone();
    a.store.saveList('labs', [lab('l1', 40), lab('l2', 50)], any);
    a.store.saveList('context', [{ latitude: 51 }], any);
    a.store.saveList('routines', [{ id: 'r1', name: 'A', exercises: [{ exerciseId: 'x', sets: 3, reps: 8, restSec: 60 }] }], any);
    await a.client.sync(); await b.client.sync();
    expect(b.store.loadList('labs', any)).toEqual([lab('l1', 40), lab('l2', 50)]);
    expect(b.store.loadList('context', any)).toEqual([{ latitude: 51 }]);
    a.store.saveList('labs', [lab('l1', 41), lab('l2', 50)], any);
    b.store.saveList('labs', [lab('l1', 40), lab('l2', 55)], any);
    for (const p of [a, b, a]) await p.client.sync();
    await b.client.sync();
    for (const p of [a, b]) expect(p.store.loadList('labs', any)).toEqual([lab('l1', 41), lab('l2', 55)]);
  });
  it('a delete on one phone removes the item everywhere and a stale phone cannot bring it back', async () => {
    const { phone } = setup(), a = phone(), b = phone();
    a.store.saveList('health', [injury('h1'), injury('h2', 'wrist')], any);
    await a.client.sync(); await b.client.sync();
    a.store.saveList('health', [injury('h1')], any);   // h2 removed
    await a.client.sync();
    b.store.saveList('health', [injury('h1'), injury('h2', 'wrist')], any);   // b has not synced: saves its old list back (no change to h2)
    await b.client.sync(); await a.client.sync();
    for (const p of [a, b]) expect(p.store.loadList('health', any).map((h) => (h as { id: string }).id)).toEqual(['h1']);
  });
  it('a health entry the coach writes reaches the phone, and the phone\'s later edit of it wins', async () => {
    const { server, phone } = setup(), a = phone();
    const tool = (args: Record<string, unknown>) => TOOLS.find((t) => t.name === 'save_item')!.run(args, { db: server.db!, date: '2030-03-01', time: '12:00' });
    await tool({ kind: 'health', item: injury('h9', 'coach added') });
    await a.client.sync();
    expect(a.store.loadList('health', any)).toEqual([injury('h9', 'coach added')]);
    a.store.saveList('health', [injury('h9', 'phone edit')], any);
    await a.client.sync();
    await tool({ kind: 'health', item: injury('h9', 'coach again, older view') });   // stamped from the stored rev (1): wins by being later
    await a.client.sync();
    expect(a.store.loadList('health', any)[0]).toMatchObject({ title: 'coach again, older view' });
  });
});
