// 6.11 routine-editor — pure editing logic: a routine as typed text, rows moved and removed, errors put on their row
import { validateRoutines, type Routine, type RoutineExercise } from '../../2-training/2.2-routines/index';

export interface EditorRow { exerciseId: string; sets: string; reps: string; load: string; rest: string }
export interface EditorForm { name: string; rows: EditorRow[] }
export interface EditorError { row: number | null; text: string }   // row null: the routine as a whole

export const blankEditor = (): EditorForm => ({ name: '', rows: [] });

export const fromRoutine = (r: Routine): EditorForm => ({
  name: r.name,
  rows: r.exercises.map((e) => ({ exerciseId: e.exerciseId, sets: String(e.sets), reps: String(e.reps), load: e.load === undefined ? '' : String(e.load), rest: String(e.restSec) })),
});

/** The same defaults a quick workout starts with (3 sets of 10, 90 s rest). */
export const addRow = (f: EditorForm, exerciseId: string): EditorForm =>
  ({ ...f, rows: [...f.rows, { exerciseId, sets: '3', reps: '10', load: '', rest: '90' }] });

export const removeRow = (f: EditorForm, i: number): EditorForm => ({ ...f, rows: f.rows.filter((_, j) => j !== i) });

export function moveRow(f: EditorForm, i: number, by: -1 | 1): EditorForm {
  const j = i + by;
  if (j < 0 || j >= f.rows.length) return f;
  const rows = [...f.rows];
  [rows[i], rows[j]] = [rows[j]!, rows[i]!];
  return { ...f, rows };
}

const WHOLE = /^\d+$/;
const DECIMAL = /^\d+(\.\d+)?$/;

/** Typed text to the shape 2.2 checks: plain numbers become numbers, anything else is passed on as text to be refused. */
function rawRow(r: EditorRow): Record<string, unknown> {
  const num = (s: string, re: RegExp) => (re.test(s.trim()) ? Number(s) : s);
  const reps = r.reps.replace(/\s+/g, '');
  return {
    exerciseId: r.exerciseId, sets: num(r.sets, WHOLE), reps: WHOLE.test(reps) ? Number(reps) : reps,
    ...(r.load.trim() === '' ? {} : { load: num(r.load, DECIMAL) }), restSec: num(r.rest, WHOLE),
  };
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'routine';
function newId(name: string, existing: Routine[]): string {
  const taken = new Set(existing.map((r) => r.id));
  const base = slug(name);
  for (let n = 1; ; n++) if (!taken.has(n === 1 ? base : `${base}-${n}`)) return n === 1 ? base : `${base}-${n}`;
}

/** Each row is checked alone through 2.2, so its message lands on that row. */
const rowError = (r: EditorRow): string | null => {
  const e = validateRoutines([{ id: 'row', name: 'row', exercises: [rawRow(r)] }]).errors[0];
  return e ? e.replace(/^row: /, '').replace('restSec', 'rest (seconds)') : null;
};

/** A routine ready to save (a new id unless `id` is given), or every problem with where it is. */
export function toRoutine(f: EditorForm, existing: Routine[], id?: string): { routine: Routine } | { errors: EditorError[] } {
  const name = f.name.trim().replace(/\s+/g, ' ');
  const errors: EditorError[] = [];
  if (!name) errors.push({ row: null, text: 'Give the routine a name.' });
  if (!f.rows.length) errors.push({ row: null, text: 'Add at least one exercise.' });
  f.rows.forEach((r, i) => { const text = rowError(r); if (text) errors.push({ row: i, text }); });
  if (errors.length) return { errors };
  const exercises = f.rows.map((r) => rawRow(r) as unknown as RoutineExercise);
  return { routine: { id: id ?? newId(name, existing), name, exercises } };
}
