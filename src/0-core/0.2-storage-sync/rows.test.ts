// 0.2 storage-sync — tests for rows, the one merge rule, and the Day view over them
import { describe, it, expect } from 'vitest';
import { pickRow, mergeRows, stampRow, tombstone, type Row } from './rows';
import { rowsOfDay, dayOfRows, diffDay, emptyRows, type Rows } from './day-view';
import { emptyDay, ZERO } from '../0.1-data-model';
import type { Day, Exercise, Meal } from '../0.1-data-model';
import { normalizeDay } from '../0.3-import-export';
import { localStore } from './local-store';
import { memoryBackend } from './store';

const row = (id: string, rev = 0, over: Partial<Row> = {}): Row => ({ id, date: '2030-01-01', rev, ...over });
const meal = (id: string, cal = 1): Meal => ({ id, rev: 0, at: '08:00', name: id, ...ZERO, cal, q: 100 });
const lift = (id: string, sets: [number, number][] = [[100, 5]], over: Partial<Exercise> = {}): Exercise => ({ id, rev: 0, at: '18:00', exercise: 'Squat', sets: sets.map((s, i) => [s[0], s[1], `${id}-s${i + 1}`]), ...over });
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
    for (const table of ['workout_entries', 'workout_sets', 'body'] as const) {
      const keys = [...rowsOfDay(a)[table], ...rowsOfDay(b)[table]].map((r) => r.id);
      expect(new Set(keys).size, table).toBe(keys.length);
    }
    expect(rowsOfDay(b).workout_sets.map((r) => r.id).sort()).toEqual(['e-2-s1', 'e-2-s2', 'e-3-s1', 'e-3-s2']);
    expect(rowsOfDay(a).body[0]!.id).toBe('body-2030-01-01-waist');
  });
  it('a set keeps its id when sets before it are removed; its place is the field n, not the id', () => {
    const d = day('2030-01-01', { training: [{ ...lift('e-1', [[1, 1], [2, 2], [3, 3]]), sets: [[2, 2, 'x'], [3, 3, 'y']] }] });
    expect(rowsOfDay(d).workout_sets.map((r) => [r.id, r.n])).toEqual([['x', 1], ['y', 2]]);
    expect(dayOfRows(d.date, rowsOfDay(d)).training[0]!.sets).toEqual([[2, 2, 'x'], [3, 3, 'y']]);
  });
  it('the view of a deleted meal or exercise lists its id in `deleted` and leaves it out', () => {
    const r = withRows(day('2030-01-01', { meals: [meal('m-1')], training: [lift('e-1', [[1, 1], [2, 2]])] }));
    r.meals = r.meals.map((x) => tombstone(x));
    r.workout_entries = r.workout_entries.map((x) => tombstone(x));            // the sets are left alone: they hide with their entry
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
  it('sets: a set missing from a copy is left alone; a listed set id deletes just that set; a new set after a deleted one is kept', () => {
    const d = day('2030-01-01', { training: [lift('e-1', [[1, 1], [2, 2], [3, 3]])] });
    expect(flat(diffDay(day('2030-01-01', { training: [lift('e-1', [[1, 1], [2, 2]])] }), stored(d)))).toEqual([]);   // an older copy with fewer sets
    const gone = flat(diffDay(day('2030-01-01', { training: [lift('e-1', [[1, 1], [2, 2]])], deleted: ['e-1-s3'] }), stored(d)));
    expect(gone).toEqual([expect.objectContaining({ id: 'e-1-s3', deleted: true })]);
    const after = stored(d); after.workout_sets = after.workout_sets.map((x) => (x.id === 'e-1-s3' ? tombstone(x, true) : x));
    const again = day('2030-01-01', { training: [{ ...lift('e-1', [[1, 1], [2, 2]]), sets: [[1, 1, 'e-1-s1'], [2, 2, 'e-1-s2'], [9, 9, 'e-1-s4']] }] });
    expect(flat(diffDay(again, after)).map((r) => r.id)).toEqual(['e-1-s4']);                                           // the new 3rd set has its own id
    expect(flat(diffDay(d, after))).toEqual([]);                                                                         // a stale copy cannot bring s3 back
  });
  it('deleting an entry hides its sets everywhere, including another phone\'s older copy of them', () => {
    const d = day('2030-01-01', { training: [lift('e-1', [[1, 1], [2, 2]])] });
    const gone = diffDay(day('2030-01-01', { deleted: ['e-1'] }), stored(d));
    expect(gone.workout_entries).toEqual([expect.objectContaining({ id: 'e-1', deleted: true })]);
    const merged = stored(d); merged.workout_entries = gone.workout_entries;
    expect(dayOfRows('2030-01-01', merged).training).toEqual([]);
    merged.workout_sets = [...merged.workout_sets, { id: 'late', date: '2030-01-01', rev: 9, entry: 'e-1', n: 3, load: 5, reps: 5 }];   // a set added elsewhere
    expect(dayOfRows('2030-01-01', merged).training).toEqual([]);
  });
  it('single fields are cleared only when named; a day saved without them leaves them alone', () => {
    const d = day('2030-01-01', { weight: { lb: 150, at: null }, notes: 'n', body: { waist: 1, hips: 2 }, session: { name: 'A', start: null, end: null, minutes: null }, sleep: { bed: null, wake: null, hours: 7 } });
    expect(flat(diffDay(day('2030-01-01', { body: { waist: 1 } }), stored(d)))).toEqual([]);                         // a stale, emptier copy
    const out = flat(diffDay(day('2030-01-01', { body: { waist: 1 } }), stored(d), ['weight', 'sleep', 'session', 'notes', 'body:hips']));
    expect(out.map((r) => r.id).sort()).toEqual(['body-2030-01-01-hips', 'notes-2030-01-01', 'session-2030-01-01', 'sleep-2030-01-01', 'weight-2030-01-01']);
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

describe('an exercise the app made without an id (a finished workout)', () => {
  it('gets a fresh id like its sets: a workout deleted and then done again the same way comes back as new', () => {
    const s = localStore(memoryBackend());
    const workout = { at: '18:00', exercise: 'Squat', sets: [[100, 5], [100, 5]] as [number, number][] };   // what finishSession hands over: no ids
    s.saveDay({ ...emptyDay('2030-03-01'), training: [workout] });
    const first = s.loadDays()[0]!;
    s.saveDay({ ...first, training: [], deleted: [...first.deleted, first.training[0]!.id!] });   // deleted
    s.saveDay({ ...s.loadDays()[0]!, training: [workout] });                                       // the same workout again
    const t = s.loadDays()[0]!.training;
    expect(t).toHaveLength(1);                                                                      // a derived id would match the deleted one and stay hidden
    expect(t[0]!.id).not.toBe(first.training[0]!.id);
    expect(t[0]!.sets).toHaveLength(2);
  });
});

describe('an exercise note rides on its entry row', () => {
  it('survives save, load and the row round trip; an empty note is not stored', () => {
    const s = localStore(memoryBackend());
    s.saveDay({ ...emptyDay('2030-03-01'), training: [{ at: '18:00', exercise: 'Squat', note: 'seat 4, grip wide', sets: [[100, 5]] }, { at: '18:30', exercise: 'Bench', note: '  ', sets: [[80, 5]] }] });
    const t = s.loadDays()[0]!.training;
    expect(t.find((e) => e.exercise === 'Squat')!.note).toBe('seat 4, grip wide');
    expect(t.find((e) => e.exercise === 'Bench')).not.toHaveProperty('note');
    const rows = rowsOfDay(s.loadDays()[0]!);
    expect(rows.workout_entries.find((r) => r.exercise === 'Squat')!.note).toBe('seat 4, grip wide');
    expect(dayOfRows('2030-03-01', rows).training.find((e) => e.exercise === 'Squat')!.note).toBe('seat 4, grip wide');
  });
});
