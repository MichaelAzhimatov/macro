// 2.3 live-session — finishing: the day-log entries, whether the routine changed, and saving changes back
import { makeSet, type Exercise, type Session as DaySession } from '../../0-core/0.1-data-model/index';
import type { Routine } from '../2.2-routines/index';
import type { Session, SessionExercise } from './session';

const hhmm = (iso: string) => {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};
const active = (s: Session) => s.exercises.filter((e) => !e.skipped);
/** Rows the user kept: the routine's number of rows, plus any extra row that was actually done (untouched extras do not count). */
/** The routine's set count after this workout: working rows (done, or within the routine's number). Warm-ups never count, and turning a working row into a warm-up
 *  never cuts the routine: a warm-up fills a shortfall below the routine's number (a removed row still counts as removed). */
const kept = (e: SessionExercise) => {
  const work = e.sets.filter((r) => r.t !== 'w'), base = work.filter((r, j) => r.done || j < e.target.sets).length;
  return base + Math.min(e.sets.length - work.length, Math.max(0, e.target.sets - base));
};

/** Did the workout's plan change (exercises, order, skips, number of sets) compared with the saved routine? */
export function routineChanged(routine: Routine | undefined, s: Session): boolean {
  if (!routine) return false;
  const a = active(s);
  return a.length !== routine.exercises.length
    || a.some((e, i) => e.exerciseId !== routine.exercises[i]!.exerciseId || kept(e) !== routine.exercises[i]!.sets);
}

/** Close the session. `day` is what to put in that day's log: every done set (a skipped exercise keeps the sets it did). */
export function finishSession(s: Session, routine: Routine | undefined, now: Date) {
  const training: Exercise[] = s.exercises.flatMap((e) => {
    const done = e.sets.filter((r) => r.done);
    return done.length
      ? [{ at: done[0]!.at ? hhmm(done[0]!.at) : null, exercise: e.name, ...(e.variant ? { variant: e.variant } : {}), ...(e.note?.trim() ? { note: e.note.trim() } : {}), sets: done.map((r) => makeSet(r.weight, r.reps, undefined, { t: r.t, rpe: r.rpe })) }]
      : [];
  });
  const end = now.toISOString();
  const session: DaySession = {
    name: s.name, start: hhmm(s.startedAt), end: hhmm(end),
    minutes: Math.max(0, Math.round((now.getTime() - new Date(s.startedAt).getTime()) / 60_000)),
  };
  return { session: { ...s, finishedAt: end }, day: { training, session }, changed: routineChanged(routine, s) };
}

/** The routine as this workout left it (skipped exercises dropped). With no routine, a new one named `name`. */
export function applyToRoutine(routine: Routine | undefined, s: Session, name = s.name): Routine {
  const exercises = active(s).map((e) => {
    const old = routine?.exercises.find((x) => x.exerciseId === e.exerciseId);
    const weights = e.sets.filter((r) => r.done).map((r) => r.weight);
    const best = e.assisted ? Math.min(...weights) : Math.max(0, ...weights);   // assisted: the least help; else the heaviest
    const load = weights.length && (e.assisted || best > 0) ? best : (old?.load ?? e.target.load);
    return {
      exerciseId: e.exerciseId, sets: kept(e), reps: old?.reps ?? e.target.reps,
      ...(load === undefined ? {} : { load }), restSec: old?.restSec ?? e.target.restSec,
    };
  });
  return { id: routine?.id ?? `routine-${s.startedAt}`, name: routine?.name ?? name, exercises };
}
