// 6.11 routine-editor — tests for the Plan screen's view-model (no DOM)
import { describe, expect, it } from 'vitest';
import { makeLibrary, resolveExercise } from '../../2-training/2.1-exercise-library/index';
import type { Routine } from '../../2-training/2.2-routines/index';
import { exerciseLabel, planView, PROGRESSION_RULE } from './index';

const lib = makeLibrary();
const squat = resolveExercise(lib, 'squat')!;
const routines: Routine[] = [{ id: 'a', name: 'Training A', exercises: [
  { exerciseId: squat, sets: 3, reps: '8-12', load: 100, restSec: 120 }, { exerciseId: 'x:mine', sets: 2, reps: 15, restSec: 60 }] }];

describe('6.11 planView', () => {
  const v = planView(routines, lib);

  it('lists each routine with its exercises, sets × reps, load and rest', () => {
    expect(v.rows[0]).toMatchObject({ id: 'a', title: 'Training A', meta: '2 exercises' });
    expect(v.rows[0]!.lines[0]).toEqual({ text: 'Barbell Squat', meta: '3 × 8-12 · 100 lb · rest 120 s' });
  });

  it('shows a load of 0 only when it was set, and none when there is no load', () => {
    const r = (load?: number): Routine[] => [{ id: 'z', name: 'Z', exercises: [{ exerciseId: squat, sets: 3, reps: 5, ...(load === undefined ? {} : { load }), restSec: 60 }] }];
    expect(planView(r(0), lib).rows[0]!.lines[0]!.meta).toBe('3 × 5 · 0 lb · rest 60 s');
    expect(planView(r(), lib).rows[0]!.lines[0]!.meta).toBe('3 × 5 · rest 60 s');
  });

  it('flags an exercise the library does not know, and still lists it', () => {
    expect(v.rows[0]!.lines[1]).toEqual({ text: 'x:mine', meta: '2 × 15 · rest 60 s · not in the library' });
    expect(exerciseLabel(lib, 'x:mine')).toEqual({ name: 'x:mine', known: false });
    expect(exerciseLabel(lib, squat)).toEqual({ name: 'Barbell Squat', known: true });
  });

  it('has an empty state, and states the progression rule in plain words', () => {
    expect(planView([], lib)).toMatchObject({ rows: [], empty: 'No routines yet — make one from the Workout page.' });
    expect(v.empty).toBeNull();
    expect(v.rule).toBe(PROGRESSION_RULE);
    expect(PROGRESSION_RULE.join(' ')).toMatch(/top of the rep range on every working set/i);
    expect(PROGRESSION_RULE.join(' ')).toMatch(/add load/i);
  });
});
