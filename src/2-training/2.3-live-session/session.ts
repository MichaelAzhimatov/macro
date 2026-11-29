// 2.3 live-session — the shape of a workout in progress, and how one starts (prefilled from last time)
import type { Day } from '../../0-core/0.1-data-model/index';
import type { Library } from '../2.1-exercise-library/index';
import { lastPerformance, type Routine, type RoutineExercise } from '../2.2-routines/index';

// Everything here is plain JSON (ISO time strings, no Dates or Maps), so a running session can be stored and restored.
/** t: set type ('w' warm-up, 'd' drop, 'f' to failure; absent = working). rpe: 5-10 in halves. Both are logged with the set. */
export interface SessionSet { weight: number; reps: number; done: boolean; at?: string; t?: 'w' | 'd' | 'f'; rpe?: number }
export type Target = Omit<RoutineExercise, 'exerciseId'>;
export interface SessionExercise {
  exerciseId: string; name: string; variant?: string; target: Target; sets: SessionSet[];
  bodyweight?: true;   // shown as reps; any weight is added load
  assisted?: true;     // the weight is assistance: less is better
  skipped?: true;
  barbell?: true;   // a barbell lift: the plate line and warm-up rows are offered only for these
  note?: string;    // this session's note for the exercise ("seat 4, grip wide"); saved on the day's entry
  group?: number;   // exercises with the same number are a superset: the rest timer starts after the last of them
}
export interface Session { routineId?: string; name: string; startedAt: string; exercises: SessionExercise[]; finishedAt?: string }

/** Reps for a new row: the number, or the low end of a range like "8-12". */
const lowEnd = (r: number | string) => (typeof r === 'number' ? r : parseInt(r, 10));
const row = (weight: number, reps: number): SessionSet => ({ weight, reps, done: false });

/** One exercise with `target.sets` empty rows (the routine's load, or 0, and its reps). */
export function makeEntry(lib: Library, exerciseId: string, target: Target, variant?: string): SessionExercise {
  const info = lib.byId.get(exerciseId);
  return {
    exerciseId, name: info?.name ?? exerciseId, ...(variant ? { variant } : {}), target,
    sets: Array.from({ length: target.sets }, () => row(target.load ?? 0, lowEnd(target.reps))),
    ...(info?.equipment === 'barbell' ? { barbell: true as const } : {}),
    ...(info?.kind === 'bodyweight' ? { bodyweight: true as const } : {}),
    ...(info?.kind === 'assisted' ? { assisted: true as const } : {}),
  };
}

/** A session with no routine ("just train"). */
export const newSession = (name: string, now: Date): Session => ({ name, startedAt: now.toISOString(), exercises: [] });

/** One entry per routine exercise, with the routine's number of rows. Rows copy the LAST sets of last time (the working
 *  sets, so warm-ups add no rows; exact matches only); rows with no history use the routine's target. */
export function startSession(routine: Routine, days: Day[], lib: Library, now: Date): Session {
  const exercises = routine.exercises.map(({ exerciseId, ...target }) => {
    const entry = makeEntry(lib, exerciseId, target);
    const last = lastPerformance(days, lib, exerciseId);
    const hist = (last?.sets ?? []).slice(-entry.sets.length).map(([w, r]) => row(w, r));
    return { ...entry, sets: [...hist, ...entry.sets.slice(hist.length)] };
  });
  return { ...newSession(routine.name, now), routineId: routine.id, exercises };
}
