// 0.2 storage-sync — tests for days stored one key per date, migration, and damage that cannot be missed
import { describe, it, expect } from 'vitest';
import { localStore, memoryBackend } from './index';
import { emptyDay, ZERO } from '../0.1-data-model';
import type { Day } from '../0.1-data-model';

const meal = (id: string) => ({ id, rev: 0, at: '08:00', name: id, ...ZERO, cal: 1, q: 100 });
const day = (date: string, ids: string[] = []): Day => ({ ...emptyDay(date), meals: ids.map(meal) });
const keys = (b: ReturnType<typeof memoryBackend>) => b.keys!().filter((k) => k.startsWith('macro.v1.day.')).sort();

describe('one key per date', () => {
  it('each day lives under its own key', () => {
    const b = memoryBackend();
    const s = localStore(b);
    s.saveDay(day('2030-01-01', ['a']));
    s.saveDay(day('2030-01-02', ['b']));
    expect(keys(b)).toEqual(['macro.v1.day.2030-01-01', 'macro.v1.day.2030-01-02']);
    expect(s.loadDays().map((d) => d.date)).toEqual(['2030-01-01', '2030-01-02']);
  });
  it('one damaged byte loses only that day, and says so', () => {
    const b = memoryBackend();
    const s = localStore(b);
    s.saveDay(day('2030-01-01', ['a']));
    s.saveDay(day('2030-01-02', ['b']));
    b.setItem('macro.v1.day.2030-01-01', b.getItem('macro.v1.day.2030-01-01')!.slice(0, 20));   // cut off
    const t = localStore(b);
    expect(t.loadDays().map((d) => d.date)).toEqual(['2030-01-02']);
    expect(t.problems().join()).toContain('2030-01-01');
    expect(t.damaged()).toEqual(['days']);
  });
  it('saving over a damaged day keeps a copy of the damaged text', () => {
    const b = memoryBackend();
    b.setItem('macro.v1.day.2030-01-01', '{broken');
    const s = localStore(b);
    s.saveDay(day('2030-01-01', ['a']));
    expect(b.getItem('macro.v1.day.2030-01-01.corrupt.0')).toBe('{broken');
    expect(s.loadDays()[0]!.meals).toHaveLength(1);
  });
});

describe('replacing damage', () => {
  it('forgets the server tag of a damaged day, so the next push must merge before it can overwrite', () => {
    const b = memoryBackend();
    const s = localStore(b);
    s.saveDay(day('2030-01-01', ['a']));
    s.setSeen('day:2030-01-01', 'T1');
    b.setItem('macro.v1.day.2030-01-01', '{cut');
    s.saveDay(day('2030-01-01', ['b']));
    expect(s.seen('day:2030-01-01')).toBeFalsy();
  });
});

describe('migrating the old single blob', () => {
  const legacy = (days: unknown) => { const b = memoryBackend(); b.setItem('macro.v1.days', JSON.stringify(days)); return b; };
  it('moves the days to their own keys and keeps the old blob', () => {
    const b = legacy([day('2030-01-01', ['a']), day('2030-01-02', ['b'])]);
    const before = b.getItem('macro.v1.days');
    const s = localStore(b);
    expect(s.loadDays().map((d) => d.meals[0]!.id)).toEqual(['a', 'b']);
    expect(keys(b)).toHaveLength(2);
    expect(b.getItem('macro.v1.days')).toBe(before);
    expect(s.damaged()).toEqual([]);
    s.saveDay(day('2030-01-03'));
    expect(localStore(b).loadDays()).toHaveLength(3);          // migrated once, not again over the new data
  });
  it('a record that cannot be read is reported, the blob is copied aside, the rest migrates', () => {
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
