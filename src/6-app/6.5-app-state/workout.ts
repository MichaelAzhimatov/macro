// 6.5 app-state — the workout: routines, the one in-progress session (saved on every change), and finishing into today's day
import { emptyDay, type Day, type Session as DaySession } from '../../0-core/0.1-data-model/index';
import type { Store } from '../../0-core/0.2-storage-sync/index';
import { makeLibrary } from '../../2-training/2.1-exercise-library/index';
import { validateRoutines, type Routine } from '../../2-training/2.2-routines/index';
import {
  addExercise, applyToRoutine, finishSession, makeEntry, newSession, startSession, type Session,
} from '../../2-training/2.3-live-session/index';
import { routineActions } from './routine-save';
import { validateSession } from './session-store';
import { localDate } from './state';

const DEFAULT_TARGET = { sets: 3, reps: 10, restSec: 90 };

/** One workout joins an earlier one the same day: names joined, earliest start, latest end, minutes added. */
export function mergeSession(old: DaySession | null, s: DaySession): DaySession {
  if (!old) return s;
  const pick = (a: string | null, b: string | null, f: (x: string, y: string) => string) => (a && b ? f(a, b) : a ?? b);
  return {
    name: `${old.name} + ${s.name}`,
    start: pick(old.start, s.start, (x, y) => (x <= y ? x : y)), end: pick(old.end, s.end, (x, y) => (x >= y ? x : y)),
    minutes: old.minutes === null && s.minutes === null ? null : (old.minutes ?? 0) + (s.minutes ?? 0),
  };
}

/** Add a finished workout's log entries to `date` (day created if missing). */
export function addWorkout(days: Day[], date: string, patch: { training: Day['training']; session: DaySession }): { days: Day[]; day: Day } {
  const old = days.find((d) => d.date === date) ?? emptyDay(date);
  const day = { ...old, training: [...old.training, ...patch.training], session: mergeSession(old.session, patch.session) };
  return { days: [...days.filter((d) => d.date !== date), day].sort((a, b) => a.date.localeCompare(b.date)), day };
}

export type WorkoutApi = ReturnType<typeof workoutActions>;

export function workoutActions(store: Store, now: () => Date, setDays: (d: Day[]) => void) {
  const lib = makeLibrary();
  let routines = store.loadList('routines', validateRoutines);
  const { saveRoutine, deleteRoutine, reread } = routineActions(store, (r) => { routines = r; });
  let session: Session | null = store.loadList('session', validateSession)[0] ?? null;
  const keep = (s: Session | null) => { session = s; store.saveList('session', s ? [s] : [], validateSession); };

  /** Start from a saved routine (plus any `extras` exercise ids added first), or with none for a new workout. */
  const start = (routineId: string | null, extras: string[] = []) => {
    const routine = routines.find((r) => r.id === routineId);
    let s = routine ? startSession(routine, store.loadDays(), lib, now()) : newSession('Workout', now());
    for (const id of extras) s = addExercise(s, makeEntry(lib, id, DEFAULT_TARGET));
    keep(s);
  };
  /** Apply a pure 2.3 operation to the running session and save it. */
  const change = (f: (s: Session) => Session) => { if (session) keep(f(session)); };
  const addToSession = (exerciseId: string, at?: number) => change((s) => addExercise(s, makeEntry(lib, exerciseId, DEFAULT_TARGET), at));
  const discard = () => keep(null);

  /**
   * Log the workout to the day it started on; `save` also writes the changed (or, with no routine, new) routine.
   * The routines are re-read first, and a routine deleted meanwhile is not brought back: only the day is saved.
   */
  const finish = (save: boolean, name?: string) => {
    if (!session) return;
    const stored = reread().list;
    routines = stored;
    const routine: Routine | undefined = stored.find((r) => r.id === session!.routineId);
    const deleted = session.routineId !== undefined && !routine;
    const r = finishSession(session, routine, now());
    const w = addWorkout(store.loadDays(), localDate(new Date(session.startedAt)), r.day);   // the day it started
    store.saveDay(w.day);
    setDays(w.days);
    if (save && !deleted && (r.changed || !routine)) {
      const next = applyToRoutine(routine, session, name);
      saveRoutine(routine ? next : { name: next.name, exercises: next.exercises });   // a new one gets its id from the stored list
    }
    keep(null);
  };
  return { lib, routines: () => routines, session: () => session, start, change, addToSession, finish, discard, saveRoutine, deleteRoutine };
}
