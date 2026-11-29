// 2.3 live-session — tests: plates, warm-ups, the session note and supersets
import { describe, expect, it } from 'vitest';
import { makeLibrary, resolveWithVariant } from '../2.1-exercise-library/index';
import {
  addWarmups, completeSet, finishSession, groupExercises, makeEntry, newSession, platesPerSide, plateText, restAfter, setNote, supersetNext, ungroup, warmupSets,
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
    expect(s.exercises[0]!.sets.map((r) => !!r.warmup)).toEqual([true, true, true, true, false, false]);
    expect(s.exercises[0]!.sets.at(-1)).toMatchObject({ weight: 135, reps: 5 });
    expect(addWarmups(s, 0)).toEqual(s);
    const bw = { ...three(), exercises: [makeEntry(lib, id('pushups'), { sets: 2, reps: 10, restSec: 60 })] };
    expect(addWarmups(bw, 0)).toEqual(bw);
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
  it('groups 2 or more exercises, and one alone does nothing', () => {
    const s = groupExercises(three(), [0, 1]);
    expect(s.exercises.map((e) => e.group)).toEqual([1, 1, undefined]);
    expect(groupExercises(three(), [2])).toEqual(three());
    expect(groupExercises(s, [1, 2]).exercises.map((e) => e.group)).toEqual([1, 2, 2]);
  });
  it('starts the rest after the last exercise of the group, and moves on to the next one before that', () => {
    let s = groupExercises(three(), [0, 1]);
    expect(restAfter(s, 0)).toBe(false);
    expect(restAfter(s, 1)).toBe(true);
    expect(restAfter(s, 2)).toBe(true);   // not in a group
    expect(supersetNext(s, 0)).toBe(1);
    expect(supersetNext(s, 1)).toBe(0);   // wraps round for the next set
    expect(supersetNext(s, 2)).toBeNull();
    s = { ...s, exercises: s.exercises.map((e, k) => (k === 1 ? { ...e, sets: e.sets.map((r) => ({ ...r, done: true })) } : e)) };
    expect(restAfter(s, 0)).toBe(true);   // the other one has nothing left
    expect(supersetNext(s, 0)).toBeNull();
  });
  it('ungroups one exercise, and dissolves a group left with one', () => {
    const s = ungroup(groupExercises(three(), [0, 1, 2]), 2);
    expect(s.exercises.map((e) => e.group)).toEqual([1, 1, undefined]);
    expect(ungroup(s, 1).exercises.map((e) => e.group)).toEqual([undefined, undefined, undefined]);
  });
});
