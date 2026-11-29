// 2.3 live-session — tests: plates, warm-ups, the session note and supersets
import { describe, expect, it } from 'vitest';
import { makeLibrary, resolveWithVariant } from '../2.1-exercise-library/index';
import {
  addWarmups, applyToRoutine, canSupersetWithNext, removeSet, routineChanged, nextSetType, setRpe, setType, completeSet, finishSession, makeEntry, newSession, platesPerSide, plateText, restAfter, restFor, setNote, supersetNext, supersetWithNext, ungroup, warmupSets,
  type Session,
} from './index';

const lib = makeLibrary();
const id = (n: string) => resolveWithVariant(lib, n)!.id;
const NOW = new Date(2026, 0, 5, 18, 0, 0);
const target = { sets: 2, reps: 5, load: 135, restSec: 120 };
const three = (): Session => ({ ...newSession('Test', NOW), exercises: [
  makeEntry(lib, id('squat'), target), makeEntry(lib, id('lateral raise'), { sets: 2, reps: 10, restSec: 60 }), makeEntry(lib, id('curl'), { sets: 1, reps: 10, restSec: 60 })] });

describe('2.3 plate calculator', () => {
  it('lists plates per side, biggest first, on a 45 lb bar', () => {
    expect(platesPerSide(135)).toEqual({ plates: [45], left: 0 });
    expect(platesPerSide(225)).toEqual({ plates: [45, 45], left: 0 });
    expect(platesPerSide(185).plates).toEqual([45, 25]);
    expect(plateText(100)).toBe('Per side: 25 + 2.5');
    expect(plateText(45)).toBe('Just the bar');
  });
  it('says so when a load cannot be made with the plates, or is under the bar', () => {
    expect(plateText(136)).toMatch(/0.5 lb per side cannot be loaded/);
    expect(plateText(30)).toMatch(/Lighter than the 45 lb bar/);
    expect(plateText(0)).toBe('');
  });
});

describe('2.3 warm-up calculator', () => {
  it('goes bar x 10, 50 %, 70 %, 85 % of the first working load, rounded to what can be loaded', () => {
    expect(warmupSets(200)).toEqual([{ weight: 45, reps: 10 }, { weight: 100, reps: 5 }, { weight: 140, reps: 3 }, { weight: 170, reps: 1 }]);
  });
  it('drops steps at or above the working load, repeats and bar-only plans', () => {
    expect(warmupSets(65)).toEqual([{ weight: 45, reps: 10 }, { weight: 55, reps: 1 }]);
    expect(warmupSets(45)).toEqual([]);
    expect(warmupSets(0)).toEqual([]);
  });
  it('adds the rows before the working sets, marked as warm-ups, once, and not for bodyweight lifts', () => {
    const s = addWarmups(three(), 0);
    expect(s.exercises[0]!.sets.map((r) => r.t === 'w')).toEqual([true, true, true, true, false, false]);
    expect(s.exercises[0]!.sets.at(-1)).toMatchObject({ weight: 135, reps: 5 });
    expect(addWarmups(s, 0)).toEqual(s);
    for (const name of ['pushups', 'dumbbell bench press', 'leg press', 'cable row']) {
      const one = { ...three(), exercises: [makeEntry(lib, id(name), { sets: 2, reps: 10, load: 100, restSec: 60 })] };
      expect(one.exercises[0]!.barbell, name).toBeUndefined();   // plates and warm-up rows are for barbell lifts only
      expect(addWarmups(one, 0)).toEqual(one);
    }
    expect(three().exercises[0]!.barbell).toBe(true);
  });
  it('logs warm-up rows like any row, and leaves them out of the routine\'s set count', () => {
    let s = addWarmups(three(), 0);
    s.exercises[0]!.sets.forEach((_, j) => { s = completeSet(s, 0, j, { weight: s.exercises[0]!.sets[j]!.weight, reps: s.exercises[0]!.sets[j]!.reps }, NOW); });
    const r = { id: 'a', name: 'A', exercises: [{ exerciseId: id('squat'), sets: 2, reps: 5, load: 135, restSec: 120 }, { exerciseId: id('lateral raise'), sets: 2, reps: 10, restSec: 60 }, { exerciseId: id('curl'), sets: 1, reps: 10, restSec: 60 }] };
    const done = finishSession(s, r, NOW);
    expect(done.day.training[0]!.sets).toHaveLength(6);
    expect(done.changed).toBe(false);   // 2 working sets, as in the routine: the 4 warm-ups are not extra sets
  });
});

describe('2.3 exercise note', () => {
  it('is kept on the entry that is logged, trimmed, and removed when emptied', () => {
    let s = completeSet(setNote(three(), 0, '  seat 4, grip wide '), 0, 0, { weight: 135, reps: 5 }, NOW);
    expect(finishSession(s, undefined, NOW).day.training[0]).toMatchObject({ note: 'seat 4, grip wide' });
    s = setNote(s, 0, '');
    expect('note' in s.exercises[0]!).toBe(false);
    expect('note' in finishSession(s, undefined, NOW).day.training[0]!).toBe(false);
  });
});

describe('2.3 supersets', () => {
  const pair = (): Session => supersetWithNext(three(), 0);
  it('makes a group of the exercise and the next one', () => {
    expect(pair().exercises.map((e) => e.group)).toEqual([1, 1, undefined]);
    expect(supersetWithNext(three(), 2)).toEqual(three());   // no next exercise
  });
  const four = (): Session => ({ ...three(), exercises: [...three().exercises, makeEntry(lib, id('triceps pushdown'), { sets: 1, reps: 10, restSec: 60 })] });
  it('offers the button when neither exercise is grouped, when only one is, and not when they already share a group or there is no next', () => {
    expect(canSupersetWithNext(three(), 0)).toBe(true);   // both ungrouped (the case that was missed)
    expect(canSupersetWithNext(pair(), 0)).toBe(false);   // same group
    expect(canSupersetWithNext(pair(), 1)).toBe(true);    // the next one is outside the group
    expect(canSupersetWithNext(three(), 2)).toBe(false);  // no next exercise
  });
  it('adds only the next exercise to a group', () => {
    expect(supersetWithNext(pair(), 1).exercises.map((e) => e.group)).toEqual([1, 1, 1]);
    expect(supersetWithNext(pair(), 0)).toEqual(pair());   // the next one is already in the group
  });
  it('never leaves an exercise alone: taking one from another group dissolves what is left of it', () => {
    const two = supersetWithNext(supersetWithNext(four(), 0), 2);   // [1,1] and [2,2]
    expect(two.exercises.map((e) => e.group)).toEqual([1, 1, 2, 2]);
    expect(supersetWithNext(two, 1).exercises.map((e) => e.group)).toEqual([1, 1, 1, undefined]);   // exercise 2 joined group 1; exercise 3 would have been alone in group 2
  });
  it('dissolves a group left with one exercise when one is taken out', () => {
    expect(ungroup(pair(), 0).exercises.map((e) => e.group)).toEqual([undefined, undefined, undefined]);
    expect(ungroup(supersetWithNext(pair(), 1), 2).exercises.map((e) => e.group)).toEqual([1, 1, undefined]);
  });
  it('starts the rest after the last exercise of the group, and moves on to the next one before that', () => {
    let s = pair();
    expect(restAfter(s, 0)).toBe(false);
    expect(restAfter(s, 1)).toBe(true);
    expect(restAfter(s, 2)).toBe(true);
    expect(supersetNext(s, 0)).toBe(1);
    expect(supersetNext(s, 1)).toBe(0);
    expect(supersetNext(s, 2)).toBeNull();
    s = { ...s, exercises: s.exercises.map((e, k) => (k === 1 ? { ...e, sets: e.sets.map((r) => ({ ...r, done: true })) } : e)) };
    expect(restAfter(s, 0)).toBe(true);
    expect(supersetNext(s, 0)).toBeNull();
  });

  it('does warm-ups first, outside the superset, with a short rest, then alternates the working sets (squat 2x5 + bench 2x5)', () => {
    const squat = makeEntry(lib, id('squat'), { sets: 2, reps: 5, load: 225, restSec: 180 });
    const bench = makeEntry(lib, id('bench press'), { sets: 2, reps: 5, load: 185, restSec: 120 });
    let s = supersetWithNext(addWarmups({ ...newSession('T', NOW), exercises: [squat, bench] }, 0), 0);
    const log: string[] = [];
    let at = 0;
    for (let guard = 0; guard < 30; guard++) {
      const j = s.exercises[at]!.sets.findIndex((r) => !r.done);
      if (j < 0) break;
      const r = s.exercises[at]!.sets[j]!;
      s = completeSet(s, at, j, { weight: r.weight, reps: r.reps }, NOW);
      log.push(`${s.exercises[at]!.name.split(' ')[1]}${r.t === 'w' ? '-warm' : ''} rest=${restFor(s, at, j) ?? '-'}`);
      const mate = supersetNext(s, at, j);
      if (mate !== null) at = mate;
    }
    const wu = warmupSets(225).length;
    expect(log.slice(0, wu)).toEqual(Array(wu).fill('Squat-warm rest=60'));   // all squat warm-ups first, 60 s each, no jumping to bench
    expect(log.slice(wu)).toEqual(['Squat rest=-', 'Bench rest=120', 'Squat rest=-', 'Bench rest=120']);   // the rest only after the last of the group
  });
});

describe('2.3 set types and RPE', () => {
  it('cycles working, warm-up, drop, failure and back', () => {
    expect([undefined, 'w', 'd', 'f'].map((t) => nextSetType(t as never))).toEqual(['w', 'd', 'f', undefined]);
  });
  it('sets and clears a row\'s type and RPE; a bad RPE changes nothing', () => {
    let s = setRpe(setType(three(), 0, 0, 'd'), 0, 0, 8.5);
    expect(s.exercises[0]!.sets[0]).toMatchObject({ t: 'd', rpe: 8.5 });
    expect(setRpe(s, 0, 0, 11)).toBe(s);
    expect(setRpe(s, 0, 0, 7.3)).toBe(s);
    s = setRpe(setType(s, 0, 0, undefined), 0, 0, undefined);
    expect('t' in s.exercises[0]!.sets[0]! || 'rpe' in s.exercises[0]!.sets[0]!).toBe(false);
  });
  it('logs the type and RPE with the set (warm-ups as t:w), and a plain set as [weight, reps]', () => {
    let s = addWarmups(three(), 0);
    s.exercises[0]!.sets.forEach((r, j) => { s = completeSet(s, 0, j, { weight: r.weight, reps: r.reps }, NOW); });
    s = setRpe(setType(s, 0, 5, 'f'), 0, 5, 9.5);
    const logged = finishSession(s, undefined, NOW).day.training[0]!.sets;
    expect(logged[0]).toEqual([45, 10, undefined, { t: 'w' }]);
    expect(logged[4]).toEqual([135, 5]);
    expect(logged[5]).toEqual([135, 5, undefined, { t: 'f', rpe: 9.5 }]);
  });
});

describe('2.3 warm-ups and the routine\'s set count', () => {
  const r = { id: 'a', name: 'A', exercises: [{ exerciseId: id('squat'), sets: 3, reps: 5, load: 135, restSec: 120 }] };
  const one = (sets = 3): Session => ({ ...newSession('T', NOW), exercises: [makeEntry(lib, id('squat'), { sets, reps: 5, load: 135, restSec: 120 })] });
  const full = (s: Session): Session => ({ ...s, exercises: s.exercises.map((e) => ({ ...e, sets: e.sets.map((x) => ({ ...x, done: true })) })) });
  it('turning a working set into a warm-up is not a routine change and does not cut the sets', () => {
    const s = setType(full(one()), 0, 0, 'w');
    expect(routineChanged(r, s)).toBe(false);
    expect(applyToRoutine(r, s).exercises[0]!.sets).toBe(3);
  });
  it('adding warm-up rows is not a change either, and a type change on top of them changes nothing', () => {
    const s = setType(addWarmups(full(one()), 0), 0, 4, 'w');
    expect(routineChanged(r, s)).toBe(false);
    expect(applyToRoutine(r, s).exercises[0]!.sets).toBe(3);
  });
  it('removing a row or doing an extra working set still is a change', () => {
    expect(routineChanged(r, removeSet(full(one()), 0, 2))).toBe(true);
    const more = full(one()); more.exercises[0]!.sets.push({ weight: 135, reps: 5, done: true });
    expect(routineChanged(r, more)).toBe(true);
    expect(applyToRoutine(r, more).exercises[0]!.sets).toBe(4);
  });
});
