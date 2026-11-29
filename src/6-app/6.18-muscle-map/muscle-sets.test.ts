// 6.18 muscle-map — tests: weekly working sets per body region and group, against 5.4's range, with invented rows
import { describe, expect, it } from 'vitest';
import { makeLibrary } from '../../2-training/2.1-exercise-library/index';
import type { SetRow } from '../../3-progress/3.7-workout-sets/index';
import { countSets, muscleView, plannedMuscleSets, weeklyMuscleSets } from './muscle-sets';

const lib = makeLibrary();
const row = (date: string, id: string): SetRow => ({ date, exercise_id: id, exercise: id, variant: null, kind: 'weight', session: null, set_no: 1, load: 100, reps: 8, volume: 800, basis: 'lb', e1rm: null });
const many = (date: string, id: string, n: number) => Array.from({ length: n }, () => row(date, id));
const BENCH = 'Barbell_Bench_Press_-_Medium_Grip', SQUAT = 'Barbell_Squat', RDL = 'Romanian_Deadlift', PLANK = 'Plank';
const today = '2026-03-04';   // a Wednesday; this week starts Mon 2026-03-02
const rows = [
  ...many('2026-03-02', BENCH, 6), ...many('2026-03-03', SQUAT, 8), ...many('2026-03-03', RDL, 6), ...many('2026-03-02', PLANK, 3),
  ...many('2026-02-24', BENCH, 12), ...many('2026-02-20', BENCH, 99),   // last week, and the week before (not counted)
];

describe('counting', () => {
  it('counts working sets per region and per group, this week and last', () => {
    const w = weeklyMuscleSets(rows, lib, today);
    expect(w.thisWeek.regions).toMatchObject({ chest: 6, quads: 8, hamstrings: 6, core: 3, back: 0 });
    expect(w.thisWeek.groups).toMatchObject({ chest: 6, legs: 14, core: 3 });
    expect(w.lastWeek.regions.chest).toBe(12);
  });
  it('counts a set once per group even when it hits two regions of it', () => {
    const mine = makeLibrary([{ id: 'made-up-lunge', name: 'Made-up lunge', primary: ['quadriceps', 'glutes'], secondary: [], equipment: 'other', kind: 'weight' }]);
    const c = countSets([row('2026-03-02', 'made-up-lunge')], mine);
    expect(c.regions).toMatchObject({ quads: 1, glutes: 1 });
    expect(c.groups.legs).toBe(1);
  });
});

describe('muscleView', () => {
  const w = weeklyMuscleSets(rows, lib, today);
  const v = muscleView(w.thisWeek, w.lastWeek, 'some');
  const at = (r: string) => v.regions.find((x) => x.region === r)!;
  it('judges each region by its group against the range for the experience', () => {
    expect(at('chest')).toMatchObject({ sets: 6, status: 'under', line: 'Chest: 6 sets this week (range 10–16) · 12 last week' });
    expect(at('quads')).toMatchObject({ status: 'in', line: 'Quads: 8 sets this week (legs 14, range 10–16) · 0 last week' });
    expect(at('back')).toMatchObject({ sets: 0, status: 'none' });
    expect(at('core')).toMatchObject({ status: 'unranged', line: 'Core: 3 sets this week (not ranged) · 0 last week' });
    expect(v.note).toBeUndefined();
  });
  it('says over when above the range', () => {
    const big = muscleView(countSets(many('2026-03-02', BENCH, 25), lib), null, 'some');
    expect(big.regions.find((x) => x.region === 'chest')!.status).toBe('over');
  });
  it('falls back to "some" experience and says so', () => {
    expect(muscleView(w.thisWeek, null).note).toBe('Range for some experience — build a plan to set yours.');
  });
});

describe('plannedMuscleSets', () => {
  it("adds each routine's sets for every weekday it runs", () => {
    const routines = [{ id: 'a', name: 'A', exercises: [{ exerciseId: BENCH, sets: 3, reps: 8, restSec: 90 }, { exerciseId: SQUAT, sets: 4, reps: 6, restSec: 120 }] }];
    const c = plannedMuscleSets({ mon: ['a'], thu: ['a'], fri: ['gone'] }, routines, lib);
    expect(c.regions).toMatchObject({ chest: 6, quads: 8 });
    expect(muscleView(c, null, 'new', 'planned a week').regions.find((x) => x.region === 'chest')!.line).toBe('Chest: 6 sets planned a week (range 6–10)');
  });
});
