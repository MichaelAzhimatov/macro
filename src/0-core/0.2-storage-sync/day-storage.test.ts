// 0.2 storage-sync — tests for rows stored one key per table and date, the move from older layouts, and damage that cannot be missed
import { describe, it, expect } from 'vitest';
import { localStore, memoryBackend } from './index';
import { emptyDay, ZERO } from '../0.1-data-model';
import type { Day } from '../0.1-data-model';

const meal = (id: string) => ({ id, rev: 0, at: '08:00', name: id, ...ZERO, cal: 1, q: 100 });
const day = (date: string, ids: string[] = [], over: Partial<Day> = {}): Day => ({ ...emptyDay(date), meals: ids.map(meal), ...over });
const keys = (b: ReturnType<typeof memoryBackend>, prefix = 'macro.v2.') => b.keys!().filter((k) => k.startsWith(prefix) && !k.includes('.corrupt.') && /\d{4}-\d{2}-\d{2}$/.test(k)).sort();

describe('one key per table and date', () => {
  it('each table of each day lives under its own key', () => {
    const b = memoryBackend();
    const s = localStore(b);
    s.saveDay(day('2030-01-01', ['a'], { notes: 'n' }));
    s.saveDay(day('2030-01-02', ['b']));
    expect(keys(b)).toEqual(['macro.v2.meals.2030-01-01', 'macro.v2.meals.2030-01-02', 'macro.v2.notes.2030-01-01']);
    expect(s.loadDays().map((d) => d.date)).toEqual(['2030-01-01', '2030-01-02']);
  });
  it('one damaged byte loses only that table of that day, keeps the rest, and says so', () => {
    const b = memoryBackend();
    const s = localStore(b);
    s.saveDay(day('2030-01-01', ['a'], { notes: 'kept' }));
    s.saveDay(day('2030-01-02', ['b']));
    b.setItem('macro.v2.meals.2030-01-01', b.getItem('macro.v2.meals.2030-01-01')!.slice(0, 20));   // cut off
    const t = localStore(b);
    const days = t.loadDays();
    expect(days.map((d) => d.date)).toEqual(['2030-01-01', '2030-01-02']);
    expect(days[0]).toMatchObject({ meals: [], notes: 'kept' });
    expect(days[1]!.meals).toHaveLength(1);
    expect(t.problems().join()).toContain('macro.v2.meals.2030-01-01');
    expect(t.damaged()).toEqual(['days']);
  });
  it('saving over a damaged table-day keeps a copy of the damaged text', () => {
    const b = memoryBackend();
    b.setItem('macro.v2.meals.2030-01-01', '{broken');
    const s = localStore(b);
    s.saveDay(day('2030-01-01', ['a']));
    expect(b.getItem('macro.v2.meals.2030-01-01.corrupt.0')).toBe('{broken');
    expect(s.loadDays()[0]!.meals).toHaveLength(1);
  });
  it('one unreadable row is dropped and reported, the others stay', () => {
    const b = memoryBackend();
    b.setItem('macro.v2.meals.2030-01-01', JSON.stringify([{ id: 'ok', date: '2030-01-01', rev: 0, at: null, name: 'x', cal: 1, protein: 0, carb: 0, fat: 0, sugar: 0, fiber: 0, q: 100 }, { id: '', date: 'bad' }]));
    const s = localStore(b);
    expect(s.loadDays()[0]!.meals).toHaveLength(1);
    expect(s.damaged()).toEqual(['days']);
  });
});

describe('migrating from the older layouts', () => {
  const legacy = (days: unknown) => { const b = memoryBackend(); b.setItem('macro.v1.days', JSON.stringify(days)); return b; };
  it('the old single blob becomes rows and is kept', () => {
    const b = legacy([day('2030-01-01', ['a']), day('2030-01-02', ['b'])]);
    const before = b.getItem('macro.v1.days');
    const s = localStore(b);
    expect(s.loadDays().map((d) => d.meals[0]!.id)).toEqual(['a', 'b']);
    expect(keys(b)).toHaveLength(2);
    expect(b.getItem('macro.v1.days')).toBe(before);
    expect(b.getItem('macro.v2.migrated')).not.toBeNull();
    expect(s.damaged()).toEqual([]);
    s.saveDay(day('2030-01-03', ['c']));
    expect(localStore(b).loadDays()).toHaveLength(3);          // migrated once, not again over the new data
  });
  it('the one-key-per-day layout becomes rows too, and its keys are kept', () => {
    const b = memoryBackend();
    const d = day('2030-01-01', ['a', 'b'], { weight: { lb: 150, at: '07:00' }, notes: 'n', deleted: ['gone'], revs: { weight: 3, sleep: 0, body: 0, session: 0, notes: 0 } });
    b.setItem('macro.v1.day.2030-01-01', JSON.stringify(d));
    const s = localStore(b);
    const out = s.loadDays()[0]!;
    expect(out).toMatchObject({ meals: [{ id: 'a' }, { id: 'b' }], weight: { lb: 150, at: '07:00' }, notes: 'n', deleted: ['gone'] });
    expect(out.revs.weight).toBe(3);
    expect(b.getItem('macro.v1.day.2030-01-01')).toBe(JSON.stringify(d));
  });
  it('lists the old keys it kept, and nothing else', () => {
    const b = legacy([day('2030-01-01', ['a'])]);
    b.setItem('macro.v1.day.2030-01-02', JSON.stringify(day('2030-01-02', ['b'])));
    const s = localStore(b);
    s.loadDays();
    s.saveDay(day('2030-01-03', ['c']));
    expect(s.oldCopies()).toEqual(['macro.v1.day.2030-01-02', 'macro.v1.days']);
  });
  it('an old tombstone still outranks later edits of that meal', () => {
    const b = memoryBackend();
    b.setItem('macro.v1.day.2030-01-01', JSON.stringify(day('2030-01-01', ['a'], { deleted: ['b'] })));
    const s = localStore(b);
    s.saveDay(day('2030-01-01', ['a', 'b']));                  // a stale copy that still has b
    expect(s.loadDays()[0]!.meals.map((m) => m.id)).toEqual(['a']);
  });
  it('a day that was waiting to sync has its rows marked instead', () => {
    const b = memoryBackend();
    b.setItem('macro.v1.day.2030-01-01', JSON.stringify(day('2030-01-01', ['a'], { notes: 'n' })));
    b.setItem('macro.v1.dirty', JSON.stringify({ n: 1, init: true, dirty: { 'day:2030-01-01': 1 }, seen: {} }));
    const s = localStore(b);
    s.loadDays();
    expect(Object.keys(s.dirty()).sort()).toEqual(['meals:a@2030-01-01', 'notes:notes-2030-01-01@2030-01-01']);
  });
  it('an unreadable old day is reported and kept, the other days still move', () => {
    const b = memoryBackend();
    b.setItem('macro.v1.day.2030-01-01', '{cut off');
    b.setItem('macro.v1.day.2030-01-02', JSON.stringify(day('2030-01-02', ['b'])));
    const s = localStore(b);
    expect(s.loadDays().map((d) => d.date)).toEqual(['2030-01-02']);
    expect(b.getItem('macro.v1.day.2030-01-01')).toBe('{cut off');
    expect(s.damaged()).toEqual(['days']);
  });
  it('a record of the old blob that cannot be read is reported, the blob is copied aside, the rest migrates', () => {
    const b = legacy([day('2030-01-01', ['a']), { date: 'nope' }]);
    const s = localStore(b);
    expect(s.loadDays()).toHaveLength(1);
    expect(b.getItem('macro.v1.days.corrupt.0')).toBe(b.getItem('macro.v1.days'));
    expect(s.damaged()).toEqual(['days']);
  });
  it('a wholly unreadable old blob does not crash and is kept', () => {
    const b = memoryBackend();
    b.setItem('macro.v1.days', '{oops');
    const s = localStore(b);
    expect(s.loadDays()).toEqual([]);
    expect(b.getItem('macro.v1.days.corrupt.0')).toBe('{oops');
    expect(s.damaged()).toEqual(['days']);
  });
});

describe('damage is not forgotten', () => {
  it('a kept copy stays a problem, across reloads, until acknowledged', () => {
    const b = memoryBackend();
    b.setItem('macro.v1.foods', '{oops');
    const s = localStore(b);
    s.loadFoods();
    s.saveFoods({ foods: [], composites: [] });                   // overwrites, keeping a copy
    expect(b.getItem('macro.v1.foods.corrupt.0')).toBe('{oops');
    const again = localStore(b);                                   // a new session: nothing was loaded yet
    expect(again.problems().join()).toContain('macro.v1.foods.corrupt.0');
    expect(again.damaged()).toEqual(['foods']);
    again.acknowledgeProblems();
    expect(again.damaged()).toEqual([]);
    expect(localStore(b).problems().join()).not.toContain('corrupt');
    expect(b.getItem('macro.v1.foods.corrupt.0')).toBe('{oops');   // never deleted
  });
  it('an acknowledged blob stays quiet; a new kind of damage is flagged again', () => {
    const b = memoryBackend();
    const s = localStore(b);
    b.setItem('macro.v1.targets', '{oops');
    s.loadTargets();
    expect(s.damaged()).toEqual(['targets']);
    s.acknowledgeProblems();
    s.loadTargets();
    expect(s.damaged()).toEqual([]);
    b.setItem('macro.v1.targets', '{different oops');
    s.loadTargets();
    expect(s.damaged()).toEqual(['targets']);
  });
});

describe('odd shapes and damaged keys', () => {
  it('a null exercise or a null set is cleaned, not thrown on', () => {
    const s = localStore(memoryBackend());
    const odd = (training: unknown) => ({ ...emptyDay('2030-01-03'), training } as unknown as Day);
    expect(() => s.saveDay(odd([null, 7, { exercise: 'row', sets: null }, { exercise: 'squat', sets: [null, [50, 5]] }]))).not.toThrow();
    expect(() => s.saveDay(odd('nope'))).not.toThrow();   // a training that is no list is treated as empty
    expect(s.loadDays().length).toBeGreaterThan(0);
  });
  it('kept() lists a damaged table-day still in place, not only the copies', () => {
    const b = memoryBackend();
    b.setItem('macro.v2.meals.2030-01-04', '{broken');
    b.setItem('macro.v2.notes.2030-01-04', JSON.stringify([]));
    const s = localStore(b);
    expect(s.kept(['days'])).toEqual({ 'v2.meals.2030-01-04': '{broken' });
    expect(s.kept(['review'])).toEqual({});
  });
});
