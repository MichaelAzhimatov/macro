// 2.3 live-session — the taps during a workout; each returns a new session (an out-of-range index changes nothing)
import { validRpe } from '../../0-core/0.1-data-model/index';
import type { Session, SessionExercise, SessionSet } from './session';

const onExercise = (s: Session, i: number, f: (e: SessionExercise) => SessionExercise): Session =>
  s.exercises[i] ? { ...s, exercises: s.exercises.map((e, k) => (k === i ? f(e) : e)) } : s;
const onSet = (s: Session, i: number, j: number, f: (r: SessionSet) => SessionSet): Session =>
  s.exercises[i]?.sets[j] ? onExercise(s, i, (e) => ({ ...e, sets: e.sets.map((r, k) => (k === j ? f(r) : r)) })) : s;

export type Values = { weight: number; reps: number };

/** Mark a set done with the weight and reps actually used. */
export const completeSet = (s: Session, i: number, j: number, v: Values, now: Date): Session =>
  onSet(s, i, j, (r) => ({ ...r, ...v, done: true, at: now.toISOString() }));   // keeps the row's other marks (warm-up)

/** Take a tick back (a set ticked by mistake); its numbers stay. */
export const uncompleteSet = (s: Session, i: number, j: number): Session =>
  onSet(s, i, j, ({ at: _at, ...r }) => ({ ...r, done: false }));

/** Change a row's numbers; whether it is done stays as it was. */
export const editSet = (s: Session, i: number, j: number, v: Partial<Values>): Session =>
  onSet(s, i, j, (r) => ({ ...r, ...v }));

/** The next set type when the label is tapped: working, warm-up, drop, failure, and round to working again. */
export const nextSetType = (t: SessionSet['t']): SessionSet['t'] => ({ undefined: 'w', w: 'd', d: 'f', f: undefined } as const)[String(t) as 'w'];
export const setType = (s: Session, i: number, j: number, t: SessionSet['t']): Session =>
  onSet(s, i, j, ({ t: _old, ...r }) => (t ? { ...r, t } : r));

/** Set a row's RPE (5-10 in halves); undefined clears it, and anything else changes nothing. */
export const setRpe = (s: Session, i: number, j: number, rpe: number | undefined): Session =>
  rpe === undefined || validRpe(rpe) ? onSet(s, i, j, ({ rpe: _old, ...r }) => (rpe === undefined ? r : { ...r, rpe })) : s;

/** Add a set after the last one, copying its numbers (not done). */
export const addSet = (s: Session, i: number): Session =>
  onExercise(s, i, (e) => {
    const last = e.sets[e.sets.length - 1];
    return { ...e, sets: [...e.sets, { weight: last?.weight ?? e.target.load ?? 0, reps: last?.reps ?? 1, done: false }] };
  });

export const removeSet = (s: Session, i: number, j: number): Session =>
  onExercise(s, i, (e) => ({ ...e, sets: e.sets.filter((_, k) => k !== j) }));

/** Insert an exercise at `at` (the end by default). */
export const addExercise = (s: Session, entry: SessionExercise, at = s.exercises.length): Session => {
  const list = [...s.exercises];
  list.splice(Math.max(0, Math.min(at, list.length)), 0, entry);
  return { ...s, exercises: list };
};

export const skipExercise = (s: Session, i: number, skipped = true): Session =>
  onExercise(s, i, ({ skipped: _old, ...e }) => (skipped ? { ...e, skipped: true } : e));

export function moveExercise(s: Session, from: number, to: number): Session {
  if (!s.exercises[from] || to < 0 || to >= s.exercises.length) return s;
  const list = [...s.exercises];
  list.splice(to, 0, ...list.splice(from, 1));
  return { ...s, exercises: list };
}

/** The next set to do: the first undone set of the first exercise that is not skipped. null when all are done. */
export function currentPosition(s: Session): { exercise: number; set: number } | null {
  for (const [exercise, e] of s.exercises.entries()) {
    const set = e.skipped ? -1 : e.sets.findIndex((r) => !r.done);
    if (set >= 0) return { exercise, set };
  }
  return null;
}
