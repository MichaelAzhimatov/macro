// 6.11 routine-editor — tests for the pure editing logic (no DOM)
import { describe, expect, it } from 'vitest';
import { makeLibrary, searchExercises } from '../../2-training/2.1-exercise-library/index';
import { addRow, blankEditor, exerciseMatches, fromRoutine, insertRow, moveRow, removeRow, toRoutine, type EditorForm } from './index';

const form = (o: Partial<EditorForm> = {}): EditorForm => ({
  name: 'Training A',
  rows: [{ key: 'k1', exerciseId: 'sq', sets: '3', reps: '8-12', load: '100', rest: '120' }, { key: 'k2', exerciseId: 'bp', sets: '4', reps: '6', load: '', rest: '90' }],
  ...o,
});
const ok = (f: EditorForm, id?: string) => {
  const r = toRoutine(f, id);
  if ('errors' in r) throw new Error(JSON.stringify(r.errors));
  return r.routine;
};
const errors = (f: EditorForm) => (toRoutine(f) as { errors: { row: number | null; key?: string; text: string }[] }).errors;

describe('6.11 toRoutine', () => {
  it('builds a routine: reps as a number or a range, an optional load, whole-number sets and rest', () => {
    const r = ok(form());
    expect(r).toEqual({ name: 'Training A', exercises: [
      { exerciseId: 'sq', sets: 3, reps: '8-12', load: 100, restSec: 120 }, { exerciseId: 'bp', sets: 4, reps: 6, restSec: 90 }] });
    expect('load' in r.exercises[1]!).toBe(false);
  });

  it('tidies the name and a spaced range, and keeps decimals in a load', () => {
    const r = ok(form({ name: '  Pull   day ', rows: [{ key: 'k', exerciseId: 'a', sets: '3', reps: ' 8 - 12 ', load: '42.5', rest: '60' }] }));
    expect(r.name).toBe('Pull day');
    expect(r.exercises[0]).toMatchObject({ reps: '8-12', load: 42.5 });
  });

  it('keeps an exercise id the library does not know', () => {
    expect(ok(form({ rows: [{ key: 'k', exerciseId: 'x:mine', sets: '3', reps: '10', load: '', rest: '90' }] })).exercises[0]!.exerciseId).toBe('x:mine');
  });

  it('puts each problem on its own row, in words', () => {
    const row = (o: object) => form({ rows: [{ key: 'k', exerciseId: 'a', sets: '3', reps: '10', load: '', rest: '90', ...o }] });
    expect(errors(row({ sets: '0' }))).toEqual([{ row: 0, key: 'k', text: expect.stringMatching(/sets/) }]);
    expect(errors(row({ sets: '2.5' }))[0]!.row).toBe(0);
    expect(errors(row({ reps: '12-8' }))[0]!.text).toMatch(/reps/);
    expect(errors(row({ reps: 'x' }))[0]!.text).toMatch(/reps/);
    expect(errors(row({ load: 'abc' }))[0]!.text).toMatch(/load/);
    expect(errors(row({ rest: '601' }))[0]!.text).toMatch(/restSec|rest/);
    expect(errors(form({ rows: [row({}).rows[0]!, row({ sets: '' }).rows[0]!, row({ reps: '' }).rows[0]!] })).map((e) => e.row)).toEqual([1, 2]);
  });

  it('rejects hex, exponent, plus and comma in number fields', () => {
    for (const bad of ['0x3', '1e1', '+3', '3,5']) {
      expect(errors(form({ rows: [{ key: 'k', exerciseId: 'a', sets: bad, reps: '10', load: '', rest: '90' }] }))[0]!.row).toBe(0);
    }
    expect(errors(form({ rows: [{ key: 'k', exerciseId: 'a', sets: '3', reps: '10', load: '1e2', rest: '90' }] }))[0]!.text).toMatch(/load/);
  });

  it('needs a name and at least one exercise', () => {
    expect(errors(form({ name: '  ' }))).toEqual([{ row: null, text: 'Give the routine a name.' }]);
    expect(errors(form({ rows: [] }))).toEqual([{ row: null, text: 'Add at least one exercise.' }]);
  });

  it('leaves a new routine without an id (the app picks a unique one when it saves), and keeps the id when editing', () => {
    expect('id' in ok(form())).toBe(false);
    expect(ok(form({ name: 'Renamed' }), 'training-a').id).toBe('training-a');
  });

  it('reads a decimal comma in the load, and only one', () => {
    const load = (v: string) => ok(form({ rows: [{ key: 'k', exerciseId: 'a', sets: '3', reps: '10', load: v, rest: '90' }] })).exercises[0]!.load;
    expect(load('2,5')).toBe(2.5);
    expect(load('42.5')).toBe(42.5);
    expect(errors(form({ rows: [{ key: 'k', exerciseId: 'a', sets: '3', reps: '10', load: '2,5,1', rest: '90' }] }))[0]!.text).toMatch(/load/);
    expect(errors(form({ rows: [{ key: 'k', exerciseId: 'a', sets: '3', reps: '10', load: '2,5', rest: '9,0' }] }))[0]!.text).toMatch(/rest/);
  });

  it('puts each error on its row key, which stays with the row when rows move', () => {
    const f = form({ rows: [{ key: 'k1', exerciseId: 'a', sets: '0', reps: '10', load: '', rest: '90' }, { key: 'k2', exerciseId: 'b', sets: '3', reps: '10', load: '', rest: '90' }] });
    expect(errors(f).map((e) => e.key)).toEqual(['k1']);
    expect(errors(moveRow(f, 0, 1)).map((e) => [e.row, e.key])).toEqual([[1, 'k1']]);
    expect(errors(removeRow(f, 1)).map((e) => e.key)).toEqual(['k1']);
    expect('routine' in toRoutine(removeRow(f, 0))).toBe(true);   // removing the bad row removes its error
  });
});

describe('6.11 editing rows', () => {
  const rows = (...ids: string[]) => form({ rows: ids.map((exerciseId) => ({ key: exerciseId, exerciseId, sets: '3', reps: '10', load: '', rest: '90' })) });
  const ids = (f: EditorForm) => f.rows.map((r) => r.exerciseId);

  it('adds a row with the same defaults a quick workout uses', () => {
    expect(addRow(blankEditor(), 'sq').rows).toEqual([{ key: expect.any(String), exerciseId: 'sq', sets: '3', reps: '10', load: '', rest: '90' }]);
    const two = addRow(addRow(blankEditor(), 'sq'), 'sq');
    expect(new Set(two.rows.map((r) => r.key)).size).toBe(2);   // the same exercise twice: still two rows
  });

  it('moves a row up or down, and does nothing at the ends', () => {
    expect(ids(moveRow(rows('a', 'b', 'c'), 1, -1))).toEqual(['b', 'a', 'c']);
    expect(ids(moveRow(rows('a', 'b', 'c'), 1, 1))).toEqual(['a', 'c', 'b']);
    expect(ids(moveRow(rows('a', 'b', 'c'), 0, -1))).toEqual(['a', 'b', 'c']);
    expect(ids(moveRow(rows('a', 'b', 'c'), 2, 1))).toEqual(['a', 'b', 'c']);
  });

  it('removes a row without touching the others, and does not change the input', () => {
    const f = rows('a', 'b', 'c');
    expect(ids(removeRow(f, 1))).toEqual(['a', 'c']);
    expect(ids(f)).toEqual(['a', 'b', 'c']);
  });

  it('round-trips a routine through the form', () => {
    const r = ok(form());
    expect(ok(fromRoutine({ id: 'x', ...r }), 'x')).toEqual({ id: 'x', ...r });
    expect(new Set(fromRoutine({ id: 'x', ...r }).rows.map((q) => q.key)).size).toBe(2);
    expect(fromRoutine({ id: 'x', ...r }).rows[1]).toMatchObject({ sets: '4', reps: '6', load: '', rest: '90' });
  });
});

describe('6.11 undo and the exercise search', () => {
  const rows = (...ids: string[]) => form({ rows: ids.map((exerciseId) => ({ key: exerciseId, exerciseId, sets: '3', reps: '10', load: '', rest: '90' })) });

  it('puts a removed row back where it was, with its own key and typing', () => {
    const f = rows('a', 'b', 'c');
    const gone = { ...f.rows[1]!, sets: '5' };
    const after = removeRow(f, 1);
    expect(insertRow(after, gone, 1).rows.map((r) => r.key)).toEqual(['a', 'b', 'c']);
    expect(insertRow(after, gone, 1).rows[1]!.sets).toBe('5');
  });

  it('clamps the position, and does not change the input', () => {
    const f = rows('a', 'b');
    const row = { ...f.rows[0]!, key: 'z' };
    expect(insertRow(f, row, 99).rows.map((r) => r.key)).toEqual(['a', 'b', 'z']);
    expect(insertRow(f, row, -3).rows.map((r) => r.key)).toEqual(['z', 'a', 'b']);
    expect(f.rows).toHaveLength(2);
  });

  it('lists exercises in the library\'s own order, with the common lift first', () => {
    const lib = makeLibrary();
    const names = (q: string) => exerciseMatches(lib, q).map((e) => e.name);
    expect(names('squat')[0]).toBe('Barbell Squat');
    expect(names('squat')).toEqual(searchExercises(lib, 'squat', 6).map((e) => e.name));   // 2.1's order, nothing re-sorted
    expect(names('Squat')).toEqual(names('squat'));
    expect(names('bench')[0]).toBe('Barbell Bench Press - Medium Grip');
    expect(names('')).toEqual([]);
    expect(names('squat')).toHaveLength(6);
  });
});
