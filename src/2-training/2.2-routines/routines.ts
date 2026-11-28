// 2.2 routines — a saved workout: which exercises, how many sets and reps, load, rest
import { asObj, text, validateList } from '../../0-core/0.3-import-export';
import type { Library } from '../2.1-exercise-library';

export interface RoutineExercise {
  exerciseId: string;
  sets: number;
  reps: number | string;   // a number, or a range like "8-12"
  load?: number;
  restSec: number;
}

export interface Routine { id: string; name: string; exercises: RoutineExercise[] }

type Obj = Record<string, unknown>;

function whole(o: Obj, k: string, lo: number, hi: number): number {
  const v = o[k];
  if (typeof v !== 'number' || !Number.isInteger(v) || v < lo || v > hi) throw new Error(`${k} must be a whole number from ${lo} to ${hi}`);
  return v;
}

function reps(o: Obj): number | string {
  const v = o.reps;
  const range = typeof v === 'string' ? /^(\d{1,3})-(\d{1,3})$/.exec(v) : null;
  if (range && +range[1]! >= 1 && +range[1]! < +range[2]! && +range[2]! <= 100) return v as string;
  return whole(o, 'reps', 1, 100);
}

function exercise(r: unknown): RoutineExercise {
  const o = asObj(r);
  const load = o.load;
  if (load !== undefined && (typeof load !== 'number' || !Number.isFinite(load) || load < 0)) throw new Error('load must be a number of 0 or more');
  return { exerciseId: text(o, 'exerciseId'), sets: whole(o, 'sets', 1, 20), reps: reps(o), ...(load === undefined ? {} : { load }), restSec: whole(o, 'restSec', 0, 600) };
}

/** Structure only: an exercise id the library does not know is kept (see `unknownExercises`), so one rename never drops a routine. */
export const validateRoutines = (raw: unknown) =>
  validateList<Routine>(raw, (r) => {
    const o = asObj(r);
    if (!Array.isArray(o.exercises) || o.exercises.length === 0) throw new Error('exercises must be a non-empty list');
    return { id: text(o, 'id'), name: text(o, 'name'), exercises: o.exercises.map(exercise) };
  });

/** Exercise ids in the routine that the library does not know, for the screen to flag. */
export const unknownExercises = (routine: Routine, lib: Library): string[] =>
  routine.exercises.map((e) => e.exerciseId).filter((id) => !lib.byId.has(id));
