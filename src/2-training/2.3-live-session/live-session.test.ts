// 2.3 live-session — tests
import { describe, expect, it } from 'vitest';
import { emptyDay, type Day } from '../../0-core/0.1-data-model/index';
import { makeLibrary, resolveWithVariant } from '../2.1-exercise-library/index';
import type { Routine } from '../2.2-routines/index';
import {
  addExercise, addSet, applyToRoutine, completeSet, currentPosition, editSet, finishSession, makeEntry, moveExercise,
  newSession, removeSet, routineChanged, skipExercise, startSession, uncompleteSet, type Session,
} from './index';

const lib = makeLibrary();
const id = (name: string) => resolveWithVariant(lib, name)!.id;
const SQUAT = id('squat'), BIKE = id('air bike'), ASSIST = id('assisted pull-up machine');
const routine: Routine = { id: 'a', name: 'Training A', exercises: [
  { exerciseId: SQUAT, sets: 3, reps: '8-12', load: 100, restSec: 120 },
  { exerciseId: BIKE, sets: 2, reps: 20, restSec: 60 },
] };
const T0 = new Date(2026, 0, 5, 18, 0, 0), T1 = new Date(2026, 0, 5, 18, 5, 0), T2 = new Date(2026, 0, 5, 18, 50, 0);
const history = (date: string, exercise: string, sets: [number, number][]): Day => ({ ...emptyDay(date), training: [{ at: null, exercise, sets }] });
const start = (days: Day[] = []) => startSession(routine, days, lib, T0);

describe('2.3 startSession', () => {
  it('uses the routine target with the low end of a rep range when there is no history', () => {
    const s = start();
    expect(s).toMatchObject({ routineId: 'a', name: 'Training A', startedAt: T0.toISOString() });
    expect(s.exercises[0]!.sets).toEqual([{ weight: 100, reps: 8, done: false }, { weight: 100, reps: 8, done: false }, { weight: 100, reps: 8, done: false }]);
    expect(s.exercises[1]!.sets).toEqual([{ weight: 0, reps: 20, done: false }, { weight: 0, reps: 20, done: false }]);
    expect(s.exercises[0]!.name).toBe(lib.byId.get(SQUAT)!.name);
  });

  it('keeps the routine\'s number of rows and fills them from the LAST sets of last time (warm-ups add no rows)', () => {
    const name = lib.byId.get(SQUAT)!.name;
    const s = start([history('2026-01-01', name, [[45, 10], [100, 8], [110, 10], [110, 9]])]);
    expect(s.exercises[0]!.sets).toEqual([{ weight: 100, reps: 8, done: false }, { weight: 110, reps: 10, done: false }, { weight: 110, reps: 9, done: false }]);
  });

  it('fills the rows it can and uses the routine target for the rest', () => {
    const s = start([history('2026-01-01', lib.byId.get(SQUAT)!.name, [[110, 10]])]);
    expect(s.exercises[0]!.sets).toEqual([{ weight: 110, reps: 10, done: false }, { weight: 100, reps: 8, done: false }, { weight: 100, reps: 8, done: false }]);
  });

  it('does not prefill from a suggested (unconfirmed) match', () => {
    const s = start([history('2026-01-01', 'squats with a bar please', [[110, 10]])]);
    expect(s.exercises[0]!.sets).toHaveLength(3);
  });
});

describe('2.3 operations', () => {
  it('completes, edits, adds and removes sets without mutating', () => {
    const s0 = start();
    const s1 = completeSet(s0, 0, 0, { weight: 105, reps: 10 }, T1);
    expect(s1.exercises[0]!.sets[0]).toEqual({ weight: 105, reps: 10, done: true, at: T1.toISOString() });
    expect(s0.exercises[0]!.sets[0]!.done).toBe(false);
    const s2 = editSet(s1, 0, 0, { reps: 9 });
    expect(s2.exercises[0]!.sets[0]).toMatchObject({ reps: 9, done: true });
    expect(addSet(s2, 0).exercises[0]!.sets).toHaveLength(4);
    const back = uncompleteSet(s2, 0, 0);
    expect(back.exercises[0]!.sets[0]).toEqual({ weight: 105, reps: 9, done: false });
    expect(uncompleteSet(s0, 5, 0)).toBe(s0);
    expect(removeSet(s2, 0, 1).exercises[0]!.sets).toHaveLength(2);
    expect(completeSet(s0, 9, 0, { weight: 1, reps: 1 }, T1)).toBe(s0);   // out of range changes nothing
    expect(editSet(s0, 0, 9, { reps: 1 })).toBe(s0);
  });

  it('adds exercises anywhere, skips and moves them', () => {
    const s = start();
    const extra = makeEntry(lib, id('air bike'), { sets: 1, reps: 5, restSec: 30 });
    expect(addExercise(s, extra, 0).exercises.map((e) => e.exerciseId)).toEqual([BIKE, SQUAT, BIKE]);
    expect(addExercise(s, extra).exercises).toHaveLength(3);
    expect(moveExercise(s, 0, 1).exercises.map((e) => e.exerciseId)).toEqual([BIKE, SQUAT]);
    expect(moveExercise(s, 0, 5)).toBe(s);
    expect(skipExercise(s, 0).exercises[0]!.skipped).toBe(true);
    expect(skipExercise(skipExercise(s, 0), 0, false).exercises[0]!.skipped).toBeUndefined();
  });

  it('points at the next undone set, then the next exercise, skipping skipped ones', () => {
    let s = start();
    expect(currentPosition(s)).toEqual({ exercise: 0, set: 0 });
    for (const j of [0, 1, 2]) s = completeSet(s, 0, j, { weight: 100, reps: 8 }, T1);
    expect(currentPosition(s)).toEqual({ exercise: 1, set: 0 });
    expect(currentPosition(skipExercise(s, 1))).toBeNull();
    expect(currentPosition(newSession('x', T0))).toBeNull();
  });

  it('survives a JSON round-trip mid-workout', () => {
    const s = completeSet(start(), 0, 0, { weight: 105, reps: 10 }, T1);
    const back = JSON.parse(JSON.stringify(s)) as Session;
    expect(back).toEqual(s);
    expect(currentPosition(back)).toEqual({ exercise: 0, set: 1 });
  });
});

describe('2.3 finishSession', () => {
  const done = () => {
    let s = start();
    s = completeSet(s, 0, 0, { weight: 105, reps: 10 }, T1);
    s = completeSet(s, 0, 1, { weight: 105, reps: 9 }, T1);
    return completeSet(s, 1, 0, { weight: 30, reps: 20 }, T1);
  };

  it('logs done sets only, keeping any added load on bodyweight lifts, with the session times', () => {
    const r = finishSession(done(), routine, T2);
    expect(r.day.training).toEqual([
      { at: '18:05', exercise: lib.byId.get(SQUAT)!.name, sets: [[105, 10], [105, 9]] },
      { at: '18:05', exercise: lib.byId.get(BIKE)!.name, sets: [[30, 20]] },
    ]);
    expect(r.day.session).toEqual({ name: 'Training A', start: '18:00', end: '18:50', minutes: 50 });
    expect(r.session.finishedAt).toBe(T2.toISOString());
  });

  it('a skipped exercise keeps the sets it did; one with none is left out', () => {
    const r = finishSession(skipExercise(done(), 1), routine, T2);
    expect(r.day.training.map((t) => t.exercise)).toEqual([lib.byId.get(SQUAT)!.name, lib.byId.get(BIKE)!.name]);
    const none = finishSession(skipExercise(completeSet(start(), 0, 0, { weight: 100, reps: 8 }, T1), 1), routine, T2);
    expect(none.day.training.map((t) => t.exercise)).toEqual([lib.byId.get(SQUAT)!.name]);
    expect(finishSession(start(), routine, T2).day.training).toEqual([]);
    expect(none.changed).toBe(true);   // the skip still counts as a change to the routine
  });

  it('writes the exact library name, with the variant in its own field, that reads back as the same exercise', () => {
    const entry = { ...makeEntry(lib, SQUAT, { sets: 1, reps: 5, restSec: 60 }), variant: 'tempo' };
    const s = completeSet(addExercise(done(), entry), 2, 0, { weight: 60, reps: 5 }, T1);
    const out = finishSession(s, routine, T2).day.training;
    expect(out[2]).toMatchObject({ exercise: lib.byId.get(SQUAT)!.name, variant: 'tempo' });
    expect('variant' in out[0]!).toBe(false);
    for (const t of out) expect(resolveWithVariant(lib, t.exercise)).toMatchObject({ confidence: 'exact', id: id(t.exercise) });
    expect(out.map((t) => resolveWithVariant(lib, t.exercise)!.id)).toEqual([SQUAT, BIKE, SQUAT]);
  });

  it('says whether the routine changed', () => {
    expect(finishSession(done(), routine, T2).changed).toBe(false);
    expect(finishSession(addSet(done(), 0), routine, T2).changed).toBe(false);   // an untouched extra row is not a change
    expect(finishSession(completeSet(addSet(done(), 0), 0, 3, { weight: 105, reps: 8 }, T1), routine, T2).changed).toBe(true);
    expect(finishSession(removeSet(done(), 0, 2), routine, T2).changed).toBe(true);
    expect(finishSession(skipExercise(done(), 1), routine, T2).changed).toBe(true);
    expect(finishSession(moveExercise(done(), 0, 1), routine, T2).changed).toBe(true);
    expect(routineChanged(undefined, done())).toBe(false);
  });
});

describe('2.3 applyToRoutine', () => {
  it('saves the new shape: set counts, order, dropped skips, heaviest done weight as the load', () => {
    let s = completeSet(addSet(start(), 0), 0, 0, { weight: 110, reps: 8 }, T1);
    s = completeSet(s, 0, 3, { weight: 110, reps: 6 }, T1);
    s = skipExercise(moveExercise(s, 0, 1), 0);   // bike moves first and is skipped
    const r = applyToRoutine(routine, s);
    expect(r).toEqual({ id: 'a', name: 'Training A', exercises: [{ exerciseId: SQUAT, sets: 4, reps: '8-12', load: 110, restSec: 120 }] });
  });

  it('does not count an untouched extra row as a set', () => {
    expect(applyToRoutine(routine, addSet(start(), 0)).exercises[0]!.sets).toBe(3);
  });

  it('saves the LEAST assistance done for assisted lifts', () => {
    const r: Routine = { id: 'b', name: 'B', exercises: [{ exerciseId: ASSIST, sets: 2, reps: 8, load: 60, restSec: 90 }] };
    let s = startSession(r, [], lib, T0);
    expect(s.exercises[0]!.assisted).toBe(true);
    s = completeSet(completeSet(s, 0, 0, { weight: 50, reps: 8 }, T1), 0, 1, { weight: 40, reps: 6 }, T1);
    expect(applyToRoutine(r, s).exercises[0]!.load).toBe(40);
    expect(applyToRoutine(r, startSession(r, [], lib, T0)).exercises[0]!.load).toBe(60);
  });

  it('keeps the old load when nothing was done, and takes a new exercise from its target', () => {
    const s = addExercise(start(), makeEntry(lib, BIKE, { sets: 2, reps: 15, load: 5, restSec: 45 }));
    expect(applyToRoutine(routine, s).exercises.map((e) => e.load)).toEqual([100, undefined, 5]);
  });

  it('creates a new routine from an ad-hoc session', () => {
    const s = addExercise(newSession('Quick', T0), makeEntry(lib, SQUAT, { sets: 2, reps: 5, load: 80, restSec: 90 }));
    expect(applyToRoutine(undefined, s, 'My lift')).toMatchObject({ name: 'My lift', exercises: [{ exerciseId: SQUAT, sets: 2, reps: 5, load: 80, restSec: 90 }] });
    expect(applyToRoutine(undefined, s).name).toBe('Quick');
  });
});
