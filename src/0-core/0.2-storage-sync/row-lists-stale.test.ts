// 0.2 storage-sync — tests for owned lists saved from a stale copy, and for the order of the lists where order matters
import { describe, expect, it } from 'vitest';
import { localStore, memoryBackend, OWNED_DATE } from './index';

const pass = <T>(raw: unknown) => ({ items: (Array.isArray(raw) ? raw : []) as T[], errors: [] as string[] });
const lab = (id: string, over: Record<string, unknown> = {}) => ({ id, test: 'ferritin', value: 40, unit: 'ng/mL', date: '2030-02-01', note: '', ...over });
const routine = (id: string, n = 2) => ({ id, name: `day ${id}`, exercises: Array.from({ length: n }, (_, i) => ({ exerciseId: `ex${i}`, sets: 3, reps: '8-12', restSec: 90 })) });
const pair = () => { const b = memoryBackend(); return [b, localStore(b)] as const; };

describe('a stale copy of a list cannot delete what it never held, nor bring back what was deleted since', () => {
  const tabs = () => { const b = memoryBackend(); return [localStore(b), localStore(b)] as const; };
  it('a copy loaded before another tab added an item does not delete it', () => {
    const [a, c] = tabs();
    a.saveList('labs', [lab('l1'), lab('l2')], pass);
    const held = a.loadList('labs', pass);
    c.loadList('labs', pass); c.saveList('labs', [...held, lab('l3')], pass);
    a.saveList('labs', [lab('l1', { value: 77 }), lab('l2')], pass);   // a edits l1 from its old copy
    expect(c.loadList('labs', pass).map((l) => (l as { id: string }).id)).toEqual(['l1', 'l2', 'l3']);
    expect(c.loadList('labs', pass)[0]).toMatchObject({ value: 77 });
  });
  it('a copy loaded before another tab deleted an item does not bring it back, but still saves its own edit', () => {
    const [a, c] = tabs();
    a.saveList('labs', [lab('l1'), lab('l2')], pass);
    const held = a.loadList('labs', pass);
    c.loadList('labs', pass); c.saveList('labs', [lab('l1')], pass);   // l2 deleted in the other tab
    a.saveList('labs', held.map((l) => ((l as { id: string }).id === 'l1' ? lab('l1', { value: 5 }) : l)), pass);
    expect(c.loadList('labs', pass)).toEqual([lab('l1', { value: 5 })]);
    expect(c.getRow('labs', OWNED_DATE, 'l2')).toMatchObject({ deleted: true });
  });
  it('after loading again, putting the item back on purpose works; a copy that never loaded the list is not held back', () => {
    const [a, c] = tabs();
    a.saveList('favourites', [{ id: 'x' }], pass); a.saveList('favourites', [], pass);
    expect(a.loadList('favourites', pass)).toEqual([]);
    a.saveList('favourites', [{ id: 'x' }], pass);
    expect(c.loadList('favourites', pass)).toEqual([{ id: 'x' }]);
    const fresh = localStore(memoryBackend());
    fresh.saveList('favourites', [{ id: 'y' }], pass); fresh.saveList('favourites', [], pass); fresh.saveList('favourites', [{ id: 'y' }], pass);
    expect(fresh.loadList('favourites', pass)).toEqual([{ id: 'y' }]);
  });
});

describe('order is kept where it matters, without touching the others', () => {
  it('favourites, routines and custom exercises come back in the order saved; deleting one leaves the others unchanged', () => {
    const [, s] = pair();
    s.saveList('favourites', [{ id: 'z' }, { id: 'a' }, { id: 'm' }], pass);
    expect(s.loadList('favourites', pass)).toEqual([{ id: 'z' }, { id: 'a' }, { id: 'm' }]);
    for (const k of Object.keys(s.dirty())) s.clean(k, s.dirty()[k]!);
    s.saveList('favourites', [{ id: 'z' }, { id: 'm' }], pass);
    expect(Object.keys(s.dirty())).toEqual([`favourites:a@${OWNED_DATE}`]);   // only the deleted one changed
    s.saveList('favourites', [{ id: 'm' }, { id: 'z' }], pass);               // a reorder
    expect(s.loadList('favourites', pass)).toEqual([{ id: 'm' }, { id: 'z' }]);
    s.saveList('routines', [routine('b', 1), routine('a', 1)], pass);
    expect(s.loadList('routines', pass).map((r) => (r as { id: string }).id)).toEqual(['b', 'a']);
  });
});

