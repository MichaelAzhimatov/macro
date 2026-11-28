// 6.11 routine-editor — tests for the pure editing logic (no DOM)
import { describe, expect, it } from 'vitest';
import type { Routine } from '../../2-training/2.2-routines/index';
import { addRow, blankEditor, fromRoutine, moveRow, removeRow, toRoutine, type EditorForm } from './index';

const form = (o: Partial<EditorForm> = {}): EditorForm => ({
  name: 'Training A',
  rows: [{ exerciseId: 'sq', sets: '3', reps: '8-12', load: '100', rest: '120' }, { exerciseId: 'bp', sets: '4', reps: '6', load: '', rest: '90' }],
  ...o,
});
const ok = (f: EditorForm, existing: Routine[] = [], id?: string) => {
  const r = toRoutine(f, existing, id);
  if ('errors' in r) throw new Error(JSON.stringify(r.errors));
  return r.routine;
};
const errors = (f: EditorForm) => (toRoutine(f, []) as { errors: { row: number | null; text: string }[] }).errors;

describe('6.11 toRoutine', () => {
  it('builds a routine: reps as a number or a range, an optional load, whole-number sets and rest', () => {
    const r = ok(form());
    expect(r).toEqual({ id: 'training-a', name: 'Training A', exercises: [
      { exerciseId: 'sq', sets: 3, reps: '8-12', load: 100, restSec: 120 }, { exerciseId: 'bp', sets: 4, reps: 6, restSec: 90 }] });
    expect('load' in r.exercises[1]!).toBe(false);
  });

  it('tidies the name and a spaced range, and keeps decimals in a load', () => {
    const r = ok(form({ name: '  Pull   day ', rows: [{ exerciseId: 'a', sets: '3', reps: ' 8 - 12 ', load: '42.5', rest: '60' }] }));
    expect(r.name).toBe('Pull day');
    expect(r.exercises[0]).toMatchObject({ reps: '8-12', load: 42.5 });
  });

  it('keeps an exercise id the library does not know', () => {
    expect(ok(form({ rows: [{ exerciseId: 'x:mine', sets: '3', reps: '10', load: '', rest: '90' }] })).exercises[0]!.exerciseId).toBe('x:mine');
  });

  it('puts each problem on its own row, in words', () => {
    const row = (o: object) => form({ rows: [{ exerciseId: 'a', sets: '3', reps: '10', load: '', rest: '90', ...o }] });
    expect(errors(row({ sets: '0' }))).toEqual([{ row: 0, text: expect.stringMatching(/sets/) }]);
    expect(errors(row({ sets: '2.5' }))[0]!.row).toBe(0);
    expect(errors(row({ reps: '12-8' }))[0]!.text).toMatch(/reps/);
    expect(errors(row({ reps: 'x' }))[0]!.text).toMatch(/reps/);
    expect(errors(row({ load: 'abc' }))[0]!.text).toMatch(/load/);
    expect(errors(row({ rest: '601' }))[0]!.text).toMatch(/restSec|rest/);
    expect(errors(form({ rows: [row({}).rows[0]!, row({ sets: '' }).rows[0]!, row({ reps: '' }).rows[0]!] })).map((e) => e.row)).toEqual([1, 2]);
  });

  it('rejects hex, exponent, plus and comma in number fields', () => {
    for (const bad of ['0x3', '1e1', '+3', '3,5']) {
      expect(errors(form({ rows: [{ exerciseId: 'a', sets: bad, reps: '10', load: '', rest: '90' }] }))[0]!.row).toBe(0);
    }
    expect(errors(form({ rows: [{ exerciseId: 'a', sets: '3', reps: '10', load: '1e2', rest: '90' }] }))[0]!.text).toMatch(/load/);
  });

  it('needs a name and at least one exercise', () => {
    expect(errors(form({ name: '  ' }))).toEqual([{ row: null, text: 'Give the routine a name.' }]);
    expect(errors(form({ rows: [] }))).toEqual([{ row: null, text: 'Add at least one exercise.' }]);
  });

  it('gives a new routine a unique id from its name, and keeps the id when editing', () => {
    const taken = [{ id: 'training-a', name: 'x', exercises: [] }, { id: 'training-a-2', name: 'x', exercises: [] }] as unknown as Routine[];
    expect(ok(form(), taken).id).toBe('training-a-3');
    expect(ok(form({ name: '!!!' })).id).toBe('routine');
    expect(ok(form({ name: 'Renamed' }), taken, 'training-a').id).toBe('training-a');
  });
});

describe('6.11 editing rows', () => {
  const rows = (...ids: string[]) => form({ rows: ids.map((exerciseId) => ({ exerciseId, sets: '3', reps: '10', load: '', rest: '90' })) });
  const ids = (f: EditorForm) => f.rows.map((r) => r.exerciseId);

  it('adds a row with the same defaults a quick workout uses', () => {
    expect(addRow(blankEditor(), 'sq').rows).toEqual([{ exerciseId: 'sq', sets: '3', reps: '10', load: '', rest: '90' }]);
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
    expect(ok(fromRoutine(r), [], r.id)).toEqual(r);
    expect(fromRoutine(r).rows[1]).toMatchObject({ sets: '4', reps: '6', load: '', rest: '90' });
  });
});
