// 2.2 routines — tests: validation, unknown exercise ids, last performance from logged names
import { describe, expect, it } from 'vitest';
import { emptyDay, type Day, type Exercise } from '../../0-core/0.1-data-model';
import { makeLibrary, resolveExercise } from '../2.1-exercise-library';
import { lastPerformance, unknownExercises, unresolvedNames, unresolvedOrSuggested, validateRoutines } from './index';

const lib = makeLibrary();
const id = (name: string) => resolveExercise(lib, name)!;
const row = (o: object = {}) => ({ exerciseId: id('squat'), sets: 3, reps: 8, restSec: 120, ...o });
const routine = (o: object = {}) => ({ id: 'a', name: 'Training A', exercises: [row()], ...o });

describe('2.2 validateRoutines', () => {
  it('accepts a good routine, with reps as a number or a range and an optional load', () => {
    const r = validateRoutines([routine({ exercises: [row(), row({ reps: '8-12', load: 60 }), row({ load: 0 })] })]);
    expect(r.errors).toEqual([]);
    expect(r.items[0]!.exercises.map((e) => e.reps)).toEqual([8, '8-12', 8]);
    expect(r.items[0]!.exercises[1]).toMatchObject({ load: 60, restSec: 120 });
    expect('load' in r.items[0]!.exercises[0]!).toBe(false);
  });

  it('rejects bad fields with a row-level error and keeps the good rows', () => {
    const bad = [
      routine({ id: 'b', exercises: [row({ sets: 0 })] }), routine({ id: 'c', exercises: [row({ sets: 2.5 })] }),
      routine({ id: 'd', exercises: [row({ reps: '12-8' })] }), routine({ id: 'e', exercises: [row({ reps: 'x' })] }),
      routine({ id: 'f', exercises: [row({ reps: 101 })] }), routine({ id: 'g', exercises: [row({ load: -5 })] }),
      routine({ id: 'h', exercises: [row({ restSec: 601 })] }), routine({ id: 'i', exercises: [row({ restSec: -1 })] }),
      routine({ id: 'j', exercises: [] }), routine({ id: 'k', exercises: [row({ exerciseId: '' })] }),
      routine({ id: 'l', name: '' }), routine({ id: 'm', exercises: 'no' }),
    ];
    const r = validateRoutines([routine(), ...bad]);
    expect(r.items.map((x) => x.id)).toEqual(['a']);
    expect(r.errors).toHaveLength(bad.length);
    expect(r.errors[0]).toMatch(/^b:/);
  });

  it('rejects a repeated routine id and non-lists', () => {
    expect(validateRoutines([routine(), routine()]).errors).toEqual(['a: duplicate id']);
    expect(validateRoutines(5).errors).toHaveLength(1);
  });

  it('keeps routines whose exercise id the library does not know, and reports them', () => {
    const r = validateRoutines([routine({ exercises: [row({ exerciseId: 'x:custom' }), row()] })]);
    expect(r.errors).toEqual([]);
    expect(unknownExercises(r.items[0]!, lib)).toEqual(['x:custom']);
    expect(unknownExercises(routine() as never, lib)).toEqual([]);
  });
});

describe('2.2 lastPerformance', () => {
  const log = (date: string, ...ex: [string, [number, number][]][]): Day => ({
    ...emptyDay(date),
    training: ex.map(([exercise, sets]): Exercise => ({ at: null, exercise, sets })),
  });
  const days = [
    log('2030-01-01', ['Barbell Squat', [[100, 5]]], ['bench', [[80, 5]]]),
    log('2030-01-08', ['squat', [[105, 5], [105, 4]]], ['Overhead Press', [[40, 8]]]),
    log('2030-01-05', ['Barbell Bench Press - Medium Grip', [[82.5, 5]]]),
  ];

  it('returns the newest day that logged the exercise, whatever it was called', () => {
    expect(lastPerformance(days, lib, id('squat'))).toEqual({ date: '2030-01-08', sets: [[105, 5], [105, 4]] });
    expect(lastPerformance(days, lib, id('bench press'))).toEqual({ date: '2030-01-05', sets: [[82.5, 5]] });
    expect(lastPerformance(days, lib, id('ohp'))?.date).toBe('2030-01-08');
  });

  it('takes the later entry when a day logs it twice, skips empty entries, and returns null when never done', () => {
    const d = log('2030-02-01', ['squat', [[90, 5]]], ['Barbell Squat', [[95, 3]]], ['bench', []]);
    expect(lastPerformance([d, ...days], lib, id('squat'))?.sets).toEqual([[95, 3]]);
    expect(lastPerformance([d], lib, id('bench'))).toBeNull();
    expect(lastPerformance(days, lib, id('deadlift'))).toBeNull();
    expect(lastPerformance([], lib, id('squat'))).toBeNull();
  });

  it('lists logged names the library does not know, once each, sorted', () => {
    const d = log('2030-03-01', ['Cable Zottman', [[10, 10]]], ['squat', [[1, 1]]], ['Arm Wheel', [[0, 5]]], ['cable zottman', [[10, 8]]]);
    expect(unresolvedNames([d, ...days], lib)).toEqual(['Arm Wheel', 'Cable Zottman']);
    expect(unresolvedNames(days, lib)).toEqual([]);
  });
});

describe('2.2 suggestions are never used for prefill', () => {
  const log = (date: string, exercise: string): Day => ({ ...emptyDay(date), training: [{ at: null, exercise, sets: [[50, 10]] }] });

  it('lastPerformance ignores a name that is only a suggested match', () => {
    const d = [log('2030-04-01', 'Leg Curl (seated)'), log('2030-04-02', 'Seated Leg Curl')];
    expect(lastPerformance(d, lib, id('Seated Leg Curl'))?.date).toBe('2030-04-02');
    expect(lastPerformance([d[0]!], lib, id('Seated Leg Curl'))).toBeNull();
  });

  it('lists names with no exact match, with the suggestion when there is one', () => {
    const d = [log('2030-04-01', 'Leg Curl (seated)'), log('2030-04-02', 'Cable Zottman'), log('2030-04-03', 'leg curl (SEATED)'), log('2030-04-04', 'squat')];
    const list = unresolvedOrSuggested(d, lib);
    expect(list.map((x) => x.name)).toEqual(['Cable Zottman', 'Leg Curl (seated)']);
    expect(list[0]!.suggestion).toBeUndefined();
    expect(list[1]!.suggestion).toMatchObject({ id: id('Seated Leg Curl'), name: 'Seated Leg Curl' });
  });
});
