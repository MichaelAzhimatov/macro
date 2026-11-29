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


const h = (id: string, over: Record<string, unknown> = {}) => ({ id, kind: 'injury', title: id, status: 'active', start: '2030-01-01', notes: '', ...over });
const ids = (s: ReturnType<typeof localStore>, name = 'health') => s.loadList(name, pass).map((x) => (x as { id: string }).id).join();

describe('the protection lasts as long as the copy does', () => {
  it('saving the same old copy again still neither brings back the deleted row nor deletes the one added elsewhere', () => {
    const b = memoryBackend(), A = localStore(b), B = localStore(b);
    A.saveList('health', [h('x'), h('y')], pass);
    const old = A.loadList('health', pass); B.loadList('health', pass);
    B.saveList('health', [h('y'), h('z')], pass);                 // B deletes x, adds z
    A.saveList('health', [...old, h('w')], pass);
    expect(ids(localStore(b))).toBe('w,y,z');
    A.saveList('health', [...old, h('w'), h('v')], pass);         // the same old copy, once more
    expect(ids(localStore(b))).toBe('v,w,y,z');
    A.saveList('health', [...old, h('w'), h('v'), h('u')], pass);
    expect(ids(localStore(b))).toBe('u,v,w,y,z');
  });
  it('a copy that never loaded the list only adds and changes: nothing is deleted', () => {
    const b = memoryBackend();
    localStore(b).saveList('health', [h('x'), h('y')], pass);
    const fresh = localStore(b);
    fresh.saveList('health', [h('n'), h('x', { title: 'changed' })], pass);
    expect(ids(localStore(b))).toBe('n,x,y');
    expect(localStore(b).loadList('health', pass)).toContainEqual(h('x', { title: 'changed' }));
    fresh.saveList('health', [h('n')], pass);                      // x was sent last time, so now it is the copy's to delete; y never was
    expect(ids(localStore(b))).toBe('n,y');
  });
});

describe('what was never shown is never deleted', () => {
  it('a routine whose exercise rows have not arrived yet is not deleted by saving the list', () => {
    const [, s] = pair();
    s.absorbRows('routines', [{ id: 'R', date: OWNED_DATE, rev: 0, name: 'Push', pos: 1 }]);   // the routine row came first, its exercises are still on the way
    s.saveList('routines', [routine('Q', 1)], pass);                                          // (the list shows only Q)
    expect(s.getRow('routines', OWNED_DATE, 'R')).not.toHaveProperty('deleted');
    s.loadList('routines', pass);
    s.saveList('routines', [routine('Q', 1), routine('P', 1)], pass);
    expect(s.getRow('routines', OWNED_DATE, 'R')).not.toHaveProperty('deleted');
  });
});

describe('two phones changing different exercises of one routine keep both changes', () => {
  const rowsOf = (b: ReturnType<typeof memoryBackend>) => b.keys!().flatMap((k) => { const m = /^macro\.v2\.([a-z_]+)\.\d{4}-\d{2}-\d{2}$/.exec(k); return m ? [[m[1]!, JSON.parse(b.getItem(k)!)] as const] : []; });
  const exchange = (x: [ReturnType<typeof localStore>, ReturnType<typeof memoryBackend>], y: [ReturnType<typeof localStore>, ReturnType<typeof memoryBackend>]) => {
    const rx = rowsOf(x[1]), ry = rowsOf(y[1]);
    for (const [t, rows] of ry) x[0].absorbRows(t as never, rows); for (const [t, rows] of rx) y[0].absorbRows(t as never, rows);
  };
  it('one removes the first exercise, the other changes the last: neither is lost', () => {
    const ab = memoryBackend(), bb = memoryBackend(), A = localStore(ab), B = localStore(bb);
    const ex = (name: string, sets = 3) => ({ exerciseId: name, sets, reps: 5, restSec: 60 });
    A.saveList('routines', [{ id: 'R', name: 'A', exercises: [ex('squat'), ex('bench'), ex('row')] }], pass);
    exchange([A, ab], [B, bb]);
    const ra = A.loadList('routines', pass)[0] as { exercises: ReturnType<typeof ex>[] };
    A.saveList('routines', [{ id: 'R', name: 'A', exercises: ra.exercises.slice(1) }], pass);                                   // A removes squat
    const rb = B.loadList('routines', pass)[0] as { exercises: ReturnType<typeof ex>[] };
    B.saveList('routines', [{ id: 'R', name: 'A', exercises: rb.exercises.map((e) => (e.exerciseId === 'row' ? ex('row', 5) : e)) }], pass);   // B: row to 5 sets
    exchange([A, ab], [B, bb]);
    for (const s of [A, B]) expect((s.loadList('routines', pass)[0] as { exercises: { exerciseId: string; sets: number }[] }).exercises.map((e) => `${e.exerciseId}x${e.sets}`)).toEqual(['benchx3', 'rowx5']);
  });
  it('the one-off move gives the same row ids on every phone, so two phones moving one old blob do not double the exercises', () => {
    const blob = JSON.stringify([{ id: 'R', name: 'A', exercises: [{ exerciseId: 'a', sets: 1, reps: 5, restSec: 60 }, { exerciseId: 'b', sets: 1, reps: 5, restSec: 60 }] }]);
    const ab = memoryBackend(), bb = memoryBackend();
    ab.setItem('macro.v1.routines', blob); bb.setItem('macro.v1.routines', blob);
    const A = localStore(ab), B = localStore(bb);
    A.loadList('routines', pass); B.loadList('routines', pass);
    exchange([A, ab], [B, bb]);
    for (const s of [A, B]) expect((s.loadList('routines', pass)[0] as { exercises: unknown[] }).exercises).toHaveLength(2);
  });
});
