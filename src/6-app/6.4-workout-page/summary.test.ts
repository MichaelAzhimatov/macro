// 6.4 workout-page — tests: the plain-text summary after Finish
import { describe, expect, it } from 'vitest';
import { emptyDay, type Day } from '../../0-core/0.1-data-model/index';
import { makeLibrary } from '../../2-training/2.1-exercise-library/index';
import type { Session } from '../../2-training/2.3-live-session/index';
import { summaryText, workoutSummary } from './summary';

const lib = makeLibrary();
const day = (date: string, training: [string, [number, number][]][]): Day => ({ ...emptyDay(date), training: training.map(([exercise, sets]) => ({ at: null, exercise, sets })) });
const history = [
  day('2026-02-20', [['Barbell Squat', [[225, 5], [235, 3]]], ['Pullups', [[0, 10]]], ['Plank', [[0, 60]]]]),
  day('2026-02-24', [['Barbell Squat', [[220, 6]]]]),
];
const set = (weight: number, reps: number, warmup = false) => ({ weight, reps, done: true, ...(warmup && { warmup: true as const }) });
const session: Session = {
  name: 'Legs A', startedAt: new Date(2026, 2, 1, 9, 0).toISOString(),
  exercises: [
    { exerciseId: 'Barbell_Squat', name: 'Barbell Squat', target: { sets: 3, reps: 5, restSec: 120 }, barbell: true,
      sets: [set(135, 5, true), set(230, 5), set(230, 5), { weight: 240, reps: 5, done: false }] },
    { exerciseId: 'Pullups', name: 'Pullups', bodyweight: true, target: { sets: 2, reps: 8, restSec: 90 }, sets: [set(0, 12), set(0, 9)] },
    { exerciseId: 'Plank', name: 'Plank', target: { sets: 1, reps: 60, restSec: 60 }, sets: [set(0, 90)] },
    { exerciseId: 'Face_Pull', name: 'Face Pull', target: { sets: 2, reps: 12, restSec: 60 }, sets: [set(40, 12), set(40, 12)] },
  ],
};
const end = new Date(2026, 2, 1, 9, 52);

describe('workoutSummary', () => {
  const s = workoutSummary(session, history, lib, end);
  it('counts working sets and volume, warm-ups and undone sets excluded', () => {
    expect(s.sets).toBe(7);
    expect(s.volume).toBe(230 * 5 * 2 + 40 * 12 * 2);
    expect(s.minutes).toBe(52);
  });
  it('states records plainly: weight × reps for weight lifts, reps for bodyweight, seconds for timed', () => {
    expect(s.records).toEqual(['Barbell Squat: 230 × 5, best so far.', 'Pullups: 12 reps, most so far.', 'Plank: 90 s, longest so far.', 'Face Pull: first time.']);
  });
  it('is not a record when an earlier set was as heavy for as many reps', () => {
    const t = workoutSummary({ ...session, exercises: [{ ...session.exercises[0]!, sets: [set(225, 5), set(220, 6)] }] }, history, lib, end);
    expect(t.records).toEqual([]);
  });
  it('matches history through the library: "squat" counts against Barbell Squat', () => {
    const past = [day('2026-02-10', [['squat', [[140, 5]]]])];
    const today = { ...session, exercises: [{ ...session.exercises[0]!, sets: [set(120, 5)] }] };
    expect(workoutSummary(today, past, lib, end).records).toEqual([]);
  });
  it('counts lifted load on weighted lifts only: assisted and bodyweight add none', () => {
    const assisted = { exerciseId: 'Band_Assisted_Pull-Up', name: 'Band Assisted Pull-Up', assisted: true as const, target: { sets: 1, reps: 8, restSec: 60 }, sets: [set(50, 8)] };
    const t = workoutSummary({ ...session, exercises: [...session.exercises, assisted] }, history, lib, end);
    expect(t.volume).toBe(3260);
    expect(t.sets).toBe(8);
  });
  it('says "1 working set"', () => {
    const one = workoutSummary({ ...session, exercises: [{ ...session.exercises[3]!, sets: [set(40, 12)] }] }, history, lib, end);
    expect(summaryText(one).split('\n')[2]).toBe('1 working set · 480 lb lifted on weighted lifts (warm-ups not counted)');
  });
  it('reads as plain text', () => {
    expect(summaryText(s)).toBe([
      'Workout — 2026-03-01', 'Legs A · 52 min', '7 working sets · 3,260 lb lifted on weighted lifts (warm-ups not counted)',
      'Barbell Squat: 230 × 5, best so far.', 'Pullups: 12 reps, most so far.', 'Plank: 90 s, longest so far.', 'Face Pull: first time.',
    ].join('\n'));
  });
});
