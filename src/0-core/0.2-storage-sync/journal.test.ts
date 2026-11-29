// 0.2 storage-sync — tests for the sync journal: what changed here, in order, and what the server last said
import { describe, it, expect } from 'vitest';
import { localStore, memoryBackend } from './index';
import { emptyDay, ZERO } from '../0.1-data-model';
import type { Targets } from '../0.1-data-model';

const targets: Targets = { cal: 2000, protein: 150, carb: 200, fat: 70, sugarMax: 50, fiberMin: 28 };
const food = { key: 'rice', per: 'g' as const, macros: { ...ZERO, cal: 1 }, source: 'label' as const };

describe('dirty journal', () => {
  it('marks every save in order with a counter, and persists', () => {
    const b = memoryBackend();
    const s = localStore(b);
    s.saveDay({ ...emptyDay('2030-01-02'), notes: 'a' });
    s.saveFoods({ foods: [food], composites: [] });
    s.saveTargets(targets);
    s.saveDay({ ...emptyDay('2030-01-02'), notes: 'b' });
    expect(localStore(b).dirty()).toEqual({ foods: 2, targets: 3, 'notes:notes-2030-01-02@2030-01-02': 4 });
  });
  it('a delete is a mark, not a removal; absorbing from the server marks nothing', () => {
    const s = localStore(memoryBackend());
    s.saveDay({ ...emptyDay('2030-01-02'), notes: 'a' });
    s.deleteDay('2030-01-02');
    expect(Object.keys(s.dirty())).toEqual(['notes:notes-2030-01-02@2030-01-02']);
    s.absorbDay({ ...emptyDay('2030-01-03'), notes: 'c' });
    s.absorbFoods({ foods: [food], composites: [] });
    s.absorbTargets(targets);
    s.absorbRows('notes', [{ id: 'notes-2030-01-04', date: '2030-01-04', rev: 0, text: 'd' }]);
    expect(Object.keys(s.dirty())).toEqual(['notes:notes-2030-01-02@2030-01-02']);
    expect(s.loadDays().map((d) => d.date)).toEqual(['2030-01-02', '2030-01-03', '2030-01-04']);
  });
  it('clean removes a key only if it was not changed again since', () => {
    const s = localStore(memoryBackend());
    const key = 'notes:notes-2030-01-02@2030-01-02';
    s.saveDay({ ...emptyDay('2030-01-02'), notes: 'first' });
    const stamp = s.dirty()[key]!;
    s.saveDay({ ...emptyDay('2030-01-02'), notes: 'later' });
    s.clean(key, stamp);
    expect(Object.keys(s.dirty())).toEqual([key]);
    s.clean(key, s.dirty()[key]!);
    expect(s.dirty()).toEqual({});
  });
  it('remembers the server tag of each record', () => {
    const b = memoryBackend();
    localStore(b).setSeen('foods', 'tag-1');
    expect(localStore(b).seen('foods')).toBe('tag-1');
    expect(localStore(b).seen('targets')).toBeUndefined();
  });
  it('initSync marks data stored before the journal existed, once', () => {
    const b = memoryBackend();
    const old = localStore(b);
    old.saveDay({ ...emptyDay('2030-01-02'), notes: 'a' });
    old.saveTargets(targets);
    b.removeItem('macro.v1.dirty');                       // as if saved by an app version without the journal
    const s = localStore(b);
    s.initSync();
    expect(Object.keys(s.dirty()).sort()).toEqual(['notes:notes-2030-01-02@2030-01-02', 'targets']);
    s.clean('targets', s.dirty().targets!);
    s.initSync();
    expect(Object.keys(s.dirty())).toEqual(['notes:notes-2030-01-02@2030-01-02']);
  });
  it('an unreadable journal reads as empty and is reported', () => {
    const b = memoryBackend();
    b.setItem('macro.v1.dirty', '{oops');
    const s = localStore(b);
    expect(s.dirty()).toEqual({});
    expect(s.problems()).toHaveLength(1);
  });
  it('lists are not marked: the coach writes them', () => {
    const s = localStore(memoryBackend());
    s.saveList('review', [{ id: 'a' }], (raw) => ({ items: raw as { id: string }[], errors: [] }));
    expect(s.dirty()).toEqual({});
  });
});
