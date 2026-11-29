// 5.4 safety-rules — an invented, good 3-day plan for the tests (Mon, Wed, Fri)
import { makeLibrary, resolveExercise } from '../../2-training/2.1-exercise-library';
import type { Routine } from '../../2-training/2.2-routines';
import type { Profile, Schedule } from './index';

export const lib = makeLibrary();
export const id = (name: string) => resolveExercise(lib, name)!;
const ex = (name: string, sets: number, reps: number | string = 10, load?: number) =>
  ({ exerciseId: id(name), sets, reps, ...(load === undefined ? {} : { load }), restSec: 90 });

export const A: Routine = { id: 'a', name: 'Full body A', exercises: [
  ex('Barbell Squat', 4, 5), ex('Dumbbell Bench Press', 4), ex('Seated Cable Rows', 4), ex('Side Lateral Raise', 3)] };
export const B: Routine = { id: 'b', name: 'Full body B', exercises: [
  ex('Barbell Shoulder Press', 4, 8), ex('Leg Press', 4), ex('Wide-Grip Lat Pulldown', 4), ex('Machine Bench Press', 3),
  ex('Triceps Pushdown', 3), ex('Dumbbell Bicep Curl', 3)] };
export const C: Routine = { id: 'c', name: 'Full body C', exercises: [
  ex('Barbell Deadlift', 3, 5), ex('Incline Dumbbell Press', 4), ex('Lying Leg Curls', 3), ex('Side Lateral Raise', 3), ex('EZ-Bar Curl', 4)] };
export const GOOD: Routine[] = [A, B, C];
export const GOOD_WEEK: Schedule = { mon: ['a'], wed: ['b'], fri: ['c'] };
export const SOME: Profile = { experience: 'some', limits: { joints: [], redFlags: [] } };
export { ex };
