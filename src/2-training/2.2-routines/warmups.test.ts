// 2.2 routines — tests: the last performance is what was lifted, not the warm-ups
import { describe, expect, it } from 'vitest';
import { emptyDay, type Day } from '../../0-core/0.1-data-model';
import { makeLibrary } from '../2.1-exercise-library';
import { lastPerformance } from './index';

const lib = makeLibrary();
const SQUAT = lib.all.find((e) => e.name === 'Barbell Squat')!.id;
const day = (date: string, sets: Day['training'][number]['sets']): Day => ({ ...emptyDay(date), training: [{ at: null, exercise: 'Barbell Squat', sets }] });

describe('2.2 lastPerformance without warm-ups', () => {
  it('returns the working sets only', () => {
    const r = lastPerformance([day('2026-01-05', [[45, 10, 'a', { t: 'w' }], [225, 5, 'b']])], lib, SQUAT);
    expect(r?.sets).toEqual([[225, 5, 'b']]);
  });
  it('skips a day that has only warm-ups for that lift', () => {
    const r = lastPerformance([day('2026-01-05', [[225, 5, 'b']]), day('2026-01-12', [[45, 10, 'a', { t: 'w' }]])], lib, SQUAT);
    expect(r?.date).toBe('2026-01-05');
  });
});
