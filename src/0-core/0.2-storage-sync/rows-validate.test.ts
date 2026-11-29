// 0.2 storage-sync — one validator per row table: what the server (and anyone else) accepts as a row; unknown fields are dropped
import { describe, expect, it } from 'vitest';
import { TABLES, validateRow, type Row } from './index';

const base = { id: 'x1', date: '2030-03-01', rev: 0 };
const ok = (table: (typeof TABLES)[number], r: Row) => { const v = validateRow(table, r); if ('reason' in v) throw new Error(v.reason); return v.row; };
const why = (table: (typeof TABLES)[number], r: Row) => (validateRow(table, r) as { reason: string }).reason;
const meal = (o: Record<string, unknown> = {}): Row => ({ ...base, at: '08:00', name: 'oats', cal: 300, protein: 10, carb: 50, fat: 5, sugar: 2, fiber: 6, q: 100, ...o });

describe('0.2 validateRow: every table has a validator', () => {
  it('covers each table 0.2 knows', () => {
    for (const t of TABLES) expect(validateRow(t, { ...base, bogus: 1 } as Row), t).toBeDefined();
  });
});

describe('meals', () => {
  it('accepts a good meal and drops fields it does not know', () => {
    expect(ok('meals', meal({ evil: '<script>', nested: { a: 1 } }))).toEqual(meal());
    expect(ok('meals', meal({ at: null }))).toMatchObject({ at: null });
  });
  it('refuses bad numbers, names, times and q', () => {
    for (const bad of [{ cal: -1 }, { cal: NaN }, { cal: Infinity }, { cal: '300' }, { protein: 1e9 }, { name: 5 }, { name: 'x'.repeat(501) }, { at: '8am' }, { at: '25:00' }, { q: 101 }, { q: -1 }])
      expect(why('meals', meal(bad)), JSON.stringify(bad)).toMatch(/cal|protein|name|at|q/);
  });
  it('needs the fields of a live meal, but a tombstone may be bare', () => {
    const { cal: _c, ...noCal } = meal();
    expect(why('meals', noCal as Row)).toMatch(/missing cal/);
    expect(ok('meals', { ...base, rev: 1_000_000, deleted: true })).toEqual({ ...base, rev: 1_000_000, deleted: true });
    expect(why('meals', { ...base, deleted: true, cal: -5 })).toMatch(/cal/);   // what a tombstone does carry must still be sane
  });
});

describe('shared: id, date, rev, deleted', () => {
  it('refuses an impossible date, an unsafe rev, and deleted: false', () => {
    expect(why('meals', meal({ date: '2030-02-31' }))).toMatch(/date/);
    expect(why('meals', meal({ rev: 2 ** 53 }))).toMatch(/rev/);
    expect(why('meals', meal({ rev: 1.5 }))).toMatch(/rev/);
    expect(why('meals', meal({ deleted: false }))).toMatch(/deleted/);
    expect(ok('meals', meal({ rev: 2_000_000_000 + 1_000_000 })).rev).toBe(2_001_000_000);   // room for a tombstone
  });
});

describe('workout_entries and workout_sets', () => {
  const entry = (o: Record<string, unknown> = {}): Row => ({ ...base, at: '09:00', exercise: 'Squat', ...o });
  const set = (o: Record<string, unknown> = {}): Row => ({ ...base, entry: 'e1', n: 1, load: 185, reps: 8, ...o });
  it('an entry: when, which exercise, an optional variant', () => {
    expect(ok('workout_entries', entry({ variant: 'tempo', junk: 1 }))).toEqual(entry({ variant: 'tempo' }));
    expect(ok('workout_entries', entry({ at: null }))).toMatchObject({ at: null });
    for (const bad of [{ exercise: '' }, { exercise: 7 }, { at: '9am' }, { variant: 'v'.repeat(81) }, { note: 'n'.repeat(201) }, { note: 5 }]) expect(why('workout_entries', entry(bad)), JSON.stringify(bad)).toMatch(/exercise|at|variant|note/);
    expect(ok('workout_entries', entry({ note: 'seat 4, grip wide' }))).toMatchObject({ note: 'seat 4, grip wide' });
  });
  it('a set: the entry it belongs to, its place, load and reps', () => {
    expect(ok('workout_sets', set({ junk: 1 }))).toEqual(set());
    expect(ok('workout_sets', { ...base, deleted: true, rev: 1_000_000 })).toMatchObject({ deleted: true });   // a tombstone may be bare
    for (const bad of [{ load: undefined }, { reps: undefined }, { load: -1 }, { reps: 1e7 }, { reps: 'ten' }, { n: -1 }, { n: 1.5 }, { entry: '' }, { entry: 7 }]) expect(why('workout_sets', set(bad)), JSON.stringify(bad)).toMatch(/load|reps|n|entry/);
  });
});

describe('weighins, sleep, body, notes, sessions', () => {
  it('weighins: lb between 50 and 700, or empty', () => {
    expect(ok('weighins', { ...base, at: '07:30', lb: 180.5 })).toMatchObject({ lb: 180.5 });
    expect(ok('weighins', { ...base, at: null, lb: null })).toMatchObject({ lb: null });
    for (const lb of [49, 701, -1, '180', NaN]) expect(why('weighins', { ...base, at: null, lb } as Row), String(lb)).toMatch(/lb/);
  });
  it('sleep: times and hours', () => {
    expect(ok('sleep', { ...base, bed: '23:00', wake: '07:00', hours: 8 })).toMatchObject({ hours: 8 });
    expect(why('sleep', { ...base, bed: '23:00', wake: '07:00', hours: 25 })).toMatch(/hours/);
    expect(why('sleep', { ...base, bed: 'late', wake: null, hours: null })).toMatch(/bed/);
  });
  it('body: a named site and a number', () => {
    expect(ok('body', { ...base, site: 'waist', value: 32.5, at: null })).toMatchObject({ site: 'waist' });
    expect(why('body', { ...base, site: '', value: 1, at: null })).toMatch(/site/);
    expect(why('body', { ...base, site: 'waist', value: 'big', at: null })).toMatch(/value/);
  });
  it('notes: text up to a limit', () => {
    expect(ok('notes', { ...base, text: 'felt good' })).toMatchObject({ text: 'felt good' });
    expect(why('notes', { ...base, text: 'x'.repeat(10_001) })).toMatch(/text/);
    expect(why('notes', { ...base, text: 7 as never })).toMatch(/text/);
  });
  it('sessions: name, optional times and minutes', () => {
    expect(ok('sessions', { ...base, name: 'Training A', start: '18:00', end: null, minutes: 55 })).toMatchObject({ minutes: 55 });
    expect(why('sessions', { ...base, name: 'A', start: '6pm', end: null, minutes: null })).toMatch(/start/);
    expect(why('sessions', { ...base, name: 'A', start: null, end: null, minutes: -3 })).toMatch(/minutes/);
  });
});
