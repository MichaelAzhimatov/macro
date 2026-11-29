// 0.2 storage-sync — tests for the phone-owned lists kept as rows: same saveList/loadList calls, per-item merge, one-off move of old blobs
import { describe, expect, it } from 'vitest';
import { DELETE_JUMP } from './merge';
import { localStore, memoryBackend, validateRow, OWNED_DATE, OWNED_TABLES, TABLES, type Row, type Table } from './index';

const pass = <T>(raw: unknown) => ({ items: (Array.isArray(raw) ? raw : []) as T[], errors: [] as string[] });
const health = (id: string, over: Record<string, unknown> = {}) => ({ id, kind: 'injury', title: 'knee', status: 'active', start: '2030-01-01', notes: '', joint: 'knee', ...over });
const lab = (id: string, over: Record<string, unknown> = {}) => ({ id, test: 'ferritin', value: 40, unit: 'ng/mL', date: '2030-02-01', note: '', ...over });
const routine = (id: string, n = 2) => ({ id, name: `day ${id}`, exercises: Array.from({ length: n }, (_, i) => ({ exerciseId: `ex${i}`, sets: 3, reps: '8-12', restSec: 90, ...(i ? { load: 20 } : {}) })) });
const pair = () => { const b = memoryBackend(); return [b, localStore(b)] as const; };

describe('every kind keeps its API and round-trips through rows', () => {
  it('health, labs (date renamed), favourites, routines (two tables), aliases and custom (one table), single rows', () => {
    const [b, s] = pair();
    s.saveList('health', [health('h1'), health('h2', { kind: 'illness', joint: undefined })], pass);
    s.saveList('labs', [lab('l1')], pass);
    s.saveList('favourites', [{ id: 'squat' }], pass);
    s.saveList('routines', [routine('r1', 3), routine('r2', 1)], pass);
    s.saveList('aliases', [{ name: 'my squat', id: 'squat' }], pass);
    s.saveList('exercises', [{ id: 'custom-x', name: 'X', primary: [], secondary: [], equipment: 'other', kind: 'weight' }], pass);
    s.saveList('context', [{ latitude: 51, vegan: true }], pass);
    s.saveList('profile', [{ sex: 'f' }], pass);
    s.saveList('plan', [{ weeks: 4 }], pass);
    s.saveList('foodPrefs', [{ avoid: ['x'] }], pass);
    const t = localStore(b);   // a fresh start reads the same
    expect(t.loadList('health', pass).map((h) => (h as { id: string }).id)).toEqual(['h1', 'h2']);
    expect(t.loadList('labs', pass)).toEqual([lab('l1')]);
    expect(t.loadList('favourites', pass)).toEqual([{ id: 'squat' }]);
    expect(t.loadList('routines', pass)).toEqual([routine('r1', 3), routine('r2', 1)]);
    expect(t.loadList('aliases', pass)).toEqual([{ name: 'my squat', id: 'squat' }]);
    expect((t.loadList('exercises', pass)[0] as { name: string }).name).toBe('X');
    expect(t.loadList('aliases', pass)).toHaveLength(1);   // the two lists share a table but not their rows
    for (const [n, v] of [['context', { latitude: 51, vegan: true }], ['profile', { sex: 'f' }], ['plan', { weeks: 4 }], ['foodPrefs', { avoid: ['x'] }]] as const) expect(t.loadList(n, pass), n).toEqual([v]);
    expect(b.keys!().some((k) => k.startsWith('macro.v1.health'))).toBe(false);   // no blob any more
  });
  it('every stored row passes its table validator, and owned rows never make a Day', () => {
    const [b, s] = pair();
    s.saveList('health', [health('h1')], pass); s.saveList('labs', [lab('l1')], pass); s.saveList('routines', [routine('r1')], pass);
    s.saveList('exercises', [{ id: 'c', name: 'C' }], pass); s.saveList('aliases', [{ name: 'a', id: 'x' }], pass); s.saveList('favourites', [{ id: 'f' }], pass);
    for (const k of b.keys!().filter((k) => /^macro\.v2\.[a-z_]+\.2000-01-01$/.test(k))) {
      const t = k.split('.')[2] as Table;
      expect(OWNED_TABLES as readonly string[]).toContain(t);
      for (const r of JSON.parse(b.getItem(k)!) as Row[]) expect(validateRow(t, r), `${t} ${r.id}`).toEqual({ row: r });
    }
    expect(s.loadDays()).toEqual([]);
    expect(TABLES.length).toBe(18);
  });
});

describe('edits are per item: stamped, tombstoned, mergeable', () => {
  it('a changed item gets rev+1, an untouched one nothing, a removed one a tombstone, and a re-added one wins over its tombstone', () => {
    const [, s] = pair();
    s.saveList('health', [health('h1'), health('h2')], pass);
    s.saveList('health', [health('h1', { title: 'ankle' }), health('h2')], pass);
    expect(s.getRow('health_entries', OWNED_DATE, 'h1')).toMatchObject({ rev: 1, title: 'ankle' });
    expect(s.getRow('health_entries', OWNED_DATE, 'h2')!.rev).toBe(0);
    s.saveList('health', [health('h1', { title: 'ankle' })], pass);
    expect(s.getRow('health_entries', OWNED_DATE, 'h2')).toMatchObject({ rev: DELETE_JUMP, deleted: true });   // a delete outranks any run of edits, as for a meal
    expect(s.loadList('health', pass)).toHaveLength(1);
    s.saveList('health', [health('h1', { title: 'ankle' }), health('h2')], pass);
    expect(s.getRow('health_entries', OWNED_DATE, 'h2')).toMatchObject({ rev: DELETE_JUMP + 1 });
    expect(s.getRow('health_entries', OWNED_DATE, 'h2')!.deleted).toBeUndefined();
  });
  it('every edit marks the changed rows for sync, and only those', () => {
    const [, s] = pair();
    s.saveList('routines', [routine('r1', 2)], pass);
    for (const k of Object.keys(s.dirty())) s.clean(k, s.dirty()[k]!);
    s.saveList('routines', [routine('r1', 2)], pass);
    expect(s.dirty()).toEqual({});
    const r = routine('r1', 2); r.exercises[1]!.sets = 5;
    s.saveList('routines', [r], pass);
    const [key] = Object.keys(s.dirty());
    expect(Object.keys(s.dirty())).toHaveLength(1);
    expect(key).toMatch(/^routine_exercises:r1#.+@2000-01-01$/);
    expect(s.getRow('routine_exercises', OWNED_DATE, key!.slice('routine_exercises:'.length, -'@2000-01-01'.length))).toMatchObject({ sets: 5 });
  });
  it('two phones editing different items of one list both keep their edit; a delete on one wins over no edit on the other', () => {
    const [, a] = pair(), [, c] = pair();
    a.saveList('labs', [lab('l1'), lab('l2')], pass);
    const rowsA = (['l1', 'l2'] as const).map((id) => a.getRow('labs', OWNED_DATE, id)!);
    c.absorbRows('labs', rowsA);
    a.saveList('labs', [lab('l1', { value: 99 }), lab('l2')], pass);
    c.saveList('labs', [lab('l1'), lab('l2', { note: 'fasting' })], pass);
    for (const id of ['l1', 'l2']) { const x = c.getRow('labs', OWNED_DATE, id)!, y = a.getRow('labs', OWNED_DATE, id)!; a.absorbRows('labs', [x]); c.absorbRows('labs', [y]); }
    for (const s of [a, c]) expect(s.loadList('labs', pass)).toEqual([lab('l1', { value: 99 }), lab('l2', { note: 'fasting' })]);
  });
  it('a delete on one phone outranks a run of edits on another, and a later re-add goes above the delete', () => {
    const [, a] = pair(), [, c] = pair();
    a.saveList('favourites', [{ id: 'sq' }], pass);
    a.saveList('labs', [lab('l1', { value: 1 })], pass);
    c.absorbRows('labs', [a.getRow('labs', OWNED_DATE, 'l1')!]);
    a.saveList('labs', [], pass);
    for (const v of [2, 3, 4]) c.saveList('labs', [lab('l1', { value: v })], pass);
    a.absorbRows('labs', [c.getRow('labs', OWNED_DATE, 'l1')!]); c.absorbRows('labs', [a.getRow('labs', OWNED_DATE, 'l1')!]);
    expect(a.loadList('labs', pass)).toEqual([]);
    expect(c.loadList('labs', pass)).toEqual([]);
    c.saveList('labs', [lab('l1', { value: 9 })], pass);   // someone who has seen the delete puts it back on purpose
    a.absorbRows('labs', [c.getRow('labs', OWNED_DATE, 'l1')!]);
    expect(a.loadList('labs', pass)).toEqual([lab('l1', { value: 9 })]);
  });
  it('a routine whose exercises are all gone disappears, and exercises of a deleted routine are not shown', () => {
    const [, s] = pair();
    s.saveList('routines', [routine('r1', 2), routine('r2', 1)], pass);
    s.saveList('routines', [routine('r2', 1)], pass);
    expect(s.loadList('routines', pass).map((r) => (r as { id: string }).id)).toEqual(['r2']);
  });
  it('an empty single-row kind is a tombstone, not a crash', () => {
    const [, s] = pair();
    s.saveList('context', [{ vegan: true }], pass);
    s.saveList('context', [], pass);
    expect(s.loadList('context', pass)).toEqual([]);
    expect(s.getRow('context', OWNED_DATE, 'context')).toMatchObject({ deleted: true });
  });
});

describe('the old blobs move once and stay as old copies', () => {
  it('moves each list, marks the rows, keeps the blob, and does not move twice or over a row already there', () => {
    const b = memoryBackend();
    b.setItem('macro.v1.health', JSON.stringify([health('h1'), health('h2')]));
    b.setItem('macro.v1.plan', JSON.stringify([{ weeks: 4 }]));
    const s = localStore(b);
    // the server's copy arrived first
    s.absorbRows('health_entries', [{ ...health('h1', { title: 'from server' }), date: OWNED_DATE, rev: 3 } as Row]);
    expect(s.loadList('health', pass).map((h) => (h as { title: string }).title)).toEqual(['from server', 'knee']);
    expect(Object.keys(s.dirty())).toEqual([`health_entries:h2@${OWNED_DATE}`]);
    expect(s.loadList('plan', pass)).toEqual([{ weeks: 4 }]);
    expect(b.getItem('macro.v1.health')).not.toBeNull();
    expect(s.oldCopies()).toEqual(['macro.v1.health', 'macro.v1.plan']);
    s.saveList('health', [], pass);   // deleted on purpose: the blob must not bring them back
    expect(localStore(b).loadList('health', pass)).toEqual([]);
  });
  it('a damaged blob moves what reads and leaves the rest; a full phone shows the old copy and tries again later', () => {
    const b = memoryBackend();
    b.setItem('macro.v1.labs', JSON.stringify([lab('l1'), { id: 5 }]));
    const bad = (raw: unknown) => ({ items: (raw as { id: unknown }[]).filter((x) => typeof x.id === 'string'), errors: ['one bad'] });
    expect(localStore(b).loadList('labs', bad)).toEqual([lab('l1')]);
    const c = memoryBackend();
    c.setItem('macro.v1.favourites', JSON.stringify([{ id: 'a' }]));
    let full = true;
    const flaky = { ...c, setItem: (k: string, v: string) => { if (full && k.startsWith('macro.v2.')) throw new Error('quota'); c.setItem(k, v); } };
    const s = localStore(flaky);
    expect(s.loadList('favourites', pass)).toEqual([{ id: 'a' }]);
    expect(s.problems().join()).toContain('could not move');
    full = false;
    expect(localStore(flaky).loadList('favourites', pass)).toEqual([{ id: 'a' }]);
    expect(c.getItem('macro.v2.moved.favourites')).toBe('1');
  });
});

describe('damage and sync plumbing cover the owned tables', () => {
  it('a damaged owned table-day is reported, listed by kept(), and does not stop the others', () => {
    const [b, s] = pair();
    s.saveList('labs', [lab('l1')], pass); s.saveList('health', [health('h1')], pass);
    b.setItem(`macro.v2.labs.${OWNED_DATE}`, '{broken');
    const t = localStore(b);
    expect(t.loadList('labs', pass)).toEqual([]);
    expect(t.loadList('health', pass)).toHaveLength(1);
    expect(t.problems().join()).toContain(`macro.v2.labs.${OWNED_DATE}`);
    expect(t.kept(['days'])).toHaveProperty(`v2.labs.${OWNED_DATE}`, '{broken');
    expect(t.damaged()).toEqual(['days']);
  });
  it('the first sync marks rows that already exist', () => {
    const [b, s] = pair();
    s.saveList('favourites', [{ id: 'a' }], pass);
    b.removeItem('macro.v1.dirty');
    const t = localStore(b);
    t.initSync();
    expect(Object.keys(t.dirty())).toEqual([`favourites:a@${OWNED_DATE}`]);
  });
});
