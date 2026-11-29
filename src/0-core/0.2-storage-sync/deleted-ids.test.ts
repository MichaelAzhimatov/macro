// 0.2 storage-sync — tests for deletedIds: which items of an owned list have a tombstone (a backup restore must not bring these back; saveList still may)
import { describe, expect, it } from 'vitest';
import { localStore, memoryBackend } from './index';

const pass = <T>(raw: unknown) => ({ items: (Array.isArray(raw) ? raw : []) as T[], errors: [] as string[] });
const h = (id: string) => ({ id, kind: 'injury', title: id, status: 'active', start: '2030-01-01', notes: '' });

describe('deletedIds', () => {
  it('lists the ids deleted from a list, by the item id (alias: the name; custom exercise: its id; routine: its id)', () => {
    const s = localStore(memoryBackend());
    s.saveList('health', [h('x'), h('y')], pass); s.loadList('health', pass); s.saveList('health', [h('y')], pass);
    s.saveList('aliases', [{ name: 'my squat', id: 'sq' }, { name: 'bp', id: 'bench' }], pass); s.saveList('aliases', [{ name: 'bp', id: 'bench' }], pass);
    s.saveList('exercises', [{ id: 'custom-a', name: 'A' }, { id: 'custom-b', name: 'B' }], pass); s.saveList('exercises', [{ id: 'custom-b', name: 'B' }], pass);
    const r = (id: string) => ({ id, name: id, exercises: [{ exerciseId: 'e', sets: 3, reps: 8, restSec: 60 }] });
    s.saveList('routines', [r('r1'), r('r2')], pass); s.saveList('routines', [r('r2')], pass);
    expect(s.deletedIds('health')).toEqual(['x']);
    expect(s.deletedIds('aliases')).toEqual(['my squat']);
    expect(s.deletedIds('exercises')).toEqual(['custom-a']);
    expect(s.deletedIds('routines')).toEqual(['r1']);
    expect(s.deletedIds('labs')).toEqual([]);
    expect(s.deletedIds('review')).toEqual([]);   // not an owned list
  });
  it('is the same on another start, and an ordinary save may still put an item back on purpose', () => {
    const b = memoryBackend(), s = localStore(b);
    s.saveList('favourites', [{ id: 'a' }, { id: 'b' }], pass); s.saveList('favourites', [{ id: 'b' }], pass);
    expect(localStore(b).deletedIds('favourites')).toEqual(['a']);
    const t = localStore(b);
    t.loadList('favourites', pass); t.saveList('favourites', [{ id: 'b' }, { id: 'a' }], pass);
    expect(localStore(b).loadList('favourites', pass)).toEqual([{ id: 'b' }, { id: 'a' }]);
    expect(localStore(b).deletedIds('favourites')).toEqual([]);
  });
});
