// 3.7 workout-sets — tests: warm-up sets are not rows, so no chart or total ever sees them
import { describe, expect, it } from 'vitest';
import { emptyDay, type Day } from '../../0-core/0.1-data-model';
import { makeLibrary } from '../../2-training/2.1-exercise-library';
import { setRows } from './index';

const lib = makeLibrary();
const days: Day[] = [{ ...emptyDay('2026-01-05'), training: [{ at: null, exercise: 'Barbell Squat', sets: [[45, 10, 'a', { t: 'w' }], [225, 5, 'b'], [225, 5, 'c', { t: 'd' }]] }] }];

describe('3.7 warm-ups are not rows', () => {
  it('leaves them out and numbers the rest from 1', () => {
    const { rows } = setRows(days, lib);
    expect(rows.map((r) => [r.set_no, r.load, r.reps])).toEqual([[1, 225, 5], [2, 225, 5]]);
    expect(rows.reduce((n, r) => n + r.volume, 0)).toBe(2250);
  });
});
