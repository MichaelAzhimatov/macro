// 2.3 live-session — finishing: the day-log entries, whether the routine changed, and saving changes back
import type { Exercise, Session as DaySession } from '../../0-core/0.1-data-model/index';
import type { Routine } from '../2.2-routines/index';
import type { Session, SessionExercise } from './session';

const hhmm = (iso: string) => {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};
const active = (s: Session) => s.exercises.filter((e) => !e.skipped);
/** The name history uses: the library name, plus the variant in brackets (2.1 reads it back as the same exercise). */
const logName = (e: SessionExercise) => (e.variant ? `${e.name} (${e.variant})` : e.name);

/** Did the workout's plan change (exercises, order, skips, number of sets) compared with the saved routine? */
export function routineChanged(routine: Routine | undefined, s: Session): boolean {
  if (!routine) return false;
  const a = active(s);
  return a.length !== routine.exercises.length
    || a.some((e, i) => e.exerciseId !== routine.exercises[i]!.exerciseId || e.sets.length !== routine.exercises[i]!.sets);
}

/** Close the session. `day` is what to put in that day's log: done sets only, bodyweight as weight 0. */
export function finishSession(s: Session, routine: Routine | undefined, now: Date) {
  const training: Exercise[] = active(s).flatMap((e) => {
    const done = e.sets.filter((r) => r.done);
    return done.length
      ? [{ at: done[0]!.at ? hhmm(done[0]!.at) : null, exercise: logName(e), sets: done.map((r): [number, number] => [e.bodyweight ? 0 : r.weight, r.reps]) }]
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
    const heaviest = Math.max(0, ...e.sets.filter((r) => r.done).map((r) => r.weight));
    const load = heaviest > 0 ? heaviest : (old?.load ?? e.target.load);
    return {
      exerciseId: e.exerciseId, sets: e.sets.length, reps: old?.reps ?? e.target.reps,
      ...(load === undefined ? {} : { load }), restSec: old?.restSec ?? e.target.restSec,
    };
  });
  return { id: routine?.id ?? `routine-${s.startedAt}`, name: routine?.name ?? name, exercises };
}
