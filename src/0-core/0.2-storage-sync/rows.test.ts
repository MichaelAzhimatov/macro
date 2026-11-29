// 0.2 storage-sync — tests for rows, the one merge rule, and the Day view over them
import { describe, it, expect } from 'vitest';
import { pickRow, mergeRows, stampRow, tombstone, type Row } from './rows';
import { rowsOfDay, dayOfRows, diffDay, emptyRows, type Rows } from './day-view';
import { emptyDay, ZERO } from '../0.1-data-model';
import type { Day, Exercise, Meal } from '../0.1-data-model';
import { normalizeDay } from '../0.3-import-export';

const row = (id: string, rev = 0, over: Partial<Row> = {}): Row => ({ id, date: '2030-01-01', rev, ...over });
const meal = (id: string, cal = 1): Meal => ({ id, rev: 0, at: '08:00', name: id, ...ZERO, cal, q: 100 });
const lift = (id: string, sets: [number, number][] = [[100, 5]], over: Partial<Exercise> = {}): Exercise => ({ id, rev: 0, at: '18:00', exercise: 'Squat', sets, ...over });
const day = (date: string, over: Partial<Day> = {}): Day => normalizeDay({ ...emptyDay(date), ...over });
const withRows = (d: Day): Rows => { const r = rowsOfDay(d); return r; };
const ids = (r: Rows) => Object.values(r).flat().map((x) => x.id).sort();
const flat = (r: Rows) => Object.values(r).flat();

describe('pickRow / mergeRows', () => {
  it('higher rev wins; a tie goes to the deleted row; then to the larger JSON', () => {
    expect(pickRow(row('a', 2, { x: 1 }), row('a', 1, { x: 9 })).x).toBe(1);
    expect(pickRow(row('a', 1, { x: 9 }), row('a', 1, { deleted: true })).deleted).toBe(true);
    expect(pickRow(row('a', 1, { x: 1 }), row('a', 1, { x: 2 })).x).toBe(2);
  });
  it('is the same in either order and merging with itself changes nothing', () => {
    const a = [row('a', 1, { x: 1 }), row('b', 3, { deleted: true })], b = [row('a', 1, { x: 2 }), row('b', 2, { x: 5 }), row('c', 0)];
    expect(mergeRows(a, b)).toEqual(mergeRows(b, a));
    const m = mergeRows(a, b);
    expect(mergeRows(m, m)).toEqual(m);
    expect(mergeRows(m, a)).toEqual(m);
  });
  it('stampRow raises the rev only when the content changed, and tombstone is an edit', () => {
    const was = row('a', 4, { x: 1 });
    expect(stampRow(row('a', 0, { x: 1 }), was).rev).toBe(4);
    expect(stampRow(row('a', 0, { x: 2 }), was).rev).toBe(5);
    expect(stampRow(row('a', 7), undefined).rev).toBe(7);
    expect(tombstone(was)).toMatchObject({ deleted: true, rev: 5, x: 1 });
    expect(tombstone(was, true).rev).toBeGreaterThan(1_000_000);       // a meal's delete outranks any run of edits
  });
});

describe('the Day view', () => {
  it('a day goes to rows and back unchanged', () => {
    const d = day('2030-01-01', {
      meals: [meal('m-1', 100), meal('m-2', 200)], training: [lift('e-1', [[100, 5], [110, 3]]), lift('e-2', [], { exercise: 'Row', variant: 'tempo' })],
      weight: { lb: 150, at: '07:00' }, sleep: { bed: '23:00', wake: '07:00', hours: 8 }, session: { name: 'A', start: '18:00', end: '19:00', minutes: 60 },
      body: { waist: 32, hips: 40 }, bodyAt: '13:30', notes: 'hello',
    });
    expect(dayOfRows(d.date, withRows(d))).toEqual(d);
  });
  it('an empty day has no rows', () => {
    expect(ids(rowsOfDay(day('2030-01-01')))).toEqual([]);
    expect(dayOfRows('2030-01-01', emptyRows())).toEqual(day('2030-01-01'));
  });
  it('row ids are unique per table: two days with the same exercise, and one day with it twice, never collide', () => {
    const a = day('2030-01-01', { training: [lift('e-1', [[1, 1], [2, 2]])], body: { waist: 1 } });
    const b = day('2030-01-02', { training: [lift('e-2', [[1, 1], [2, 2]]), lift('e-3', [[1, 1], [2, 2]])], body: { waist: 1 } });
    const all = [...Object.values(rowsOfDay(a)).flat(), ...Object.values(rowsOfDay(b)).flat()];
    const keys = all.map((r) => `${r.id}`);
    expect(new Set(keys).size).toBe(keys.length);
    expect(rowsOfDay(b).workout_sets.map((r) => r.id).sort()).toEqual(['e-2.1', 'e-2.2', 'e-3.1', 'e-3.2']);
    expect(rowsOfDay(a).body[0]!.id).toBe('body-2030-01-01-waist');
    expect(rowsOfDay(b).body[0]!.id).toBe('body-2030-01-02-waist');
  });
  it('the view of a deleted meal or exercise lists its id in `deleted` and leaves it out', () => {
    const r = withRows(day('2030-01-01', { meals: [meal('m-1')], training: [lift('e-1', [[1, 1], [2, 2]])] }));
    r.meals = r.meals.map((x) => tombstone(x));
    r.workout_sets = r.workout_sets.map((x) => tombstone(x));
    expect(dayOfRows('2030-01-01', r)).toMatchObject({ meals: [], training: [], deleted: ['e-1', 'm-1'] });
  });
});

describe('diffDay', () => {
  const stored = (d: Day): Rows => { const r = rowsOfDay(d); for (const t of Object.keys(r) as (keyof Rows)[]) r[t] = r[t].map((x) => ({ ...x, rev: 1 })); return r; };
  it('writes only what changed, with the rev raised by one', () => {
    const d = day('2030-01-01', { meals: [meal('m-1', 100), meal('m-2', 200)] });
    const next = { ...d, meals: [meal('m-1', 100), meal('m-2', 250)] };
    const out = flat(diffDay(next, stored(d)));
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ id: 'm-2', rev: 2, cal: 250 });
  });
  it('never deletes a meal that is merely missing; a listed tombstone id deletes it; a stale copy cannot bring it back', () => {
    const d = day('2030-01-01', { meals: [meal('m-1'), meal('m-2')] });
    expect(flat(diffDay(day('2030-01-01', { meals: [meal('m-1')] }), stored(d)))).toEqual([]);
    const gone = flat(diffDay(day('2030-01-01', { meals: [meal('m-1')], deleted: ['m-2'] }), stored(d)));
    expect(gone).toEqual([expect.objectContaining({ id: 'm-2', deleted: true })]);
    expect(gone[0]!.rev).toBeGreaterThan(1_000_000);
    const after = stored(d); after.meals = after.meals.map((x) => (x.id === 'm-2' ? tombstone(x) : x));
    expect(flat(diffDay(d, after))).toEqual([]);                                  // the stale copy still has m-2: it stays deleted
  });
  it('sets: removing a set of an entry that is in the day deletes that row; an entry that is not in the day is left alone', () => {
    const d = day('2030-01-01', { training: [lift('e-1', [[1, 1], [2, 2], [3, 3]])] });
    const less = flat(diffDay(day('2030-01-01', { training: [lift('e-1', [[1, 1], [2, 2]])] }), stored(d)));
    expect(less).toEqual([expect.objectContaining({ id: 'e-1.3', deleted: true })]);
    expect(flat(diffDay(day('2030-01-01'), stored(d)))).toEqual([]);
  });
  it('a cleared weigh-in, sleep, session, notes or body site is an edit that deletes its row', () => {
    const d = day('2030-01-01', { weight: { lb: 150, at: null }, notes: 'n', body: { waist: 1, hips: 2 }, session: { name: 'A', start: null, end: null, minutes: null } });
    const out = flat(diffDay(day('2030-01-01', { body: { waist: 1 } }), stored(d)));
    expect(out.map((r) => r.id).sort()).toEqual(['body-2030-01-01-hips', 'notes-2030-01-01', 'session-2030-01-01', 'weight-2030-01-01']);
    expect(out.every((r) => r.deleted && r.rev === 2)).toBe(true);
  });
  it('a weight set again after being cleared brings its row back above the tombstone', () => {
    const d = day('2030-01-01', { weight: { lb: 150, at: null } });
    const st = stored(d); st.weighins = st.weighins.map((x) => tombstone(x));
    const out = flat(diffDay(day('2030-01-01', { weight: { lb: 160, at: null } }), st));
    expect(out).toEqual([expect.objectContaining({ id: 'weight-2030-01-01', lb: 160, rev: 3 })]);
    expect(out[0]!.deleted).toBeUndefined();
  });
});
