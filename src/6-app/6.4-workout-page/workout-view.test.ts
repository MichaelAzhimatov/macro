// 6.4 workout-page — tests for the view-models (components are not rendered: no jsdom)
import { describe, expect, it } from 'vitest';
import { emptyDay, type Day } from '../../0-core/0.1-data-model/index';
import { makeLibrary, resolveWithVariant } from '../../2-training/2.1-exercise-library/index';
import type { Routine } from '../../2-training/2.2-routines/index';
import { completeSet, makeEntry, newSession, skipExercise, startSession } from '../../2-training/2.3-live-session/index';
import { coverView, exerciseHeader, hintLine, noteOf, routineView, setLabel, searchRows, setLine, summaryView } from './index';

const lib = makeLibrary();
const SQUAT = resolveWithVariant(lib, 'squat')!.id, BIKE = resolveWithVariant(lib, 'air bike')!.id;
const routine: Routine = { id: 'a', name: 'Training A', exercises: [
  { exerciseId: SQUAT, sets: 3, reps: '8-12', load: 100, restSec: 120 }, { exerciseId: BIKE, sets: 2, reps: 20, restSec: 60 },
] };
const day = (date: string, name?: string): Day => ({ ...emptyDay(date), session: name ? { name, start: null, end: null, minutes: null } : null });

describe('6.4 coverView', () => {
  it('lists routines with their size and the last time each was done', () => {
    const v = coverView([routine], [day('2026-01-02', 'Training A'), day('2026-01-04', 'Recovery B'), day('2026-01-03', 'Training A + Recovery B')], '2026-01-05');
    expect(v.routines).toEqual([{ id: 'a', title: 'Training A', meta: '2 exercises · last done 2026-01-03' }]);
    expect(v.last).toBe('Recovery B · 2026-01-04');
    expect(v.thisWeek).toBe(3);
  });
  it('says plainly when nothing has been done', () => {
    const v = coverView([routine], [], '2026-01-05');
    expect(v.routines[0]!.meta).toBe('2 exercises · never done');
    expect(v).toMatchObject({ last: 'No workouts yet', thisWeek: 0 });
    expect(coverView([], [], '2026-01-05').empty).toBe('No saved workouts yet — start a new one.');
  });
  it('counts only the last 7 days for this week', () => {
    expect(coverView([], [day('2025-12-28', 'x'), day('2026-01-02', 'x')], '2026-01-05').thisWeek).toBe(1);
  });
});

describe('6.4 routineView', () => {
  it('shows sets × reps × load, bodyweight when there is none', () => {
    expect(routineView(routine, lib).map((r) => r.meta)).toEqual(['3 × 8-12 · 100 lb', '2 × 20 · bodyweight']);
    expect(routineView(routine, lib)[0]!.text).toBe(lib.byId.get(SQUAT)!.name);
  });
});

describe('6.4 setLine', () => {
  it('reads like the spec and marks done sets', () => {
    expect(setLine({ weight: 145, reps: 10, done: false }, 0, false)).toBe('Set 1 · 145 lb × 10');
    expect(setLine({ weight: 145, reps: 10, done: true }, 1, false)).toBe('Set 2 · 145 lb × 10 · ✓');
    expect(setLine({ weight: 0, reps: 8, done: false }, 2, true)).toBe('Set 3 · 8 reps');
    expect(setLine({ weight: 25, reps: 8, done: false }, 2, true)).toBe('Set 3 · +25 lb × 8');
  });
  it('names the exercise with its variant', () => {
    const row = resolveWithVariant(lib, 'inverted row')!.id;
    expect(noteOf(lib, makeEntry(lib, row, { sets: 1, reps: 5, restSec: 60 }))).toMatch(/never a chair/);
    expect(noteOf(lib, makeEntry(lib, SQUAT, { sets: 1, reps: 5, restSec: 60 }))).toBeUndefined();
    expect(exerciseHeader({ ...makeEntry(lib, SQUAT, { sets: 1, reps: 5, restSec: 60 }), variant: 'tempo' })).toBe(`${lib.byId.get(SQUAT)!.name} (tempo)`);
  });
});

describe('6.4 summaryView', () => {
  it('counts exercises, sets and volume from done sets only', () => {
    let s = startSession(routine, [], lib, new Date());
    s = completeSet(s, 0, 0, { weight: 100, reps: 8 }, new Date());
    s = completeSet(s, 0, 1, { weight: 100, reps: 7 }, new Date());
    s = completeSet(s, 1, 0, { weight: 0, reps: 20 }, new Date());
    expect(summaryView(s)).toEqual({ exercises: 2, sets: 3, volume: 1500 });   // 800 + 700; bodyweight sets add no load volume
    expect(summaryView(skipExercise(s, 0))).toEqual({ exercises: 2, sets: 3, volume: 1500 });   // a skipped exercise keeps the sets it did
    expect(summaryView(newSession('x', new Date()))).toEqual({ exercises: 0, sets: 0, volume: 0 });
  });
});

describe('6.4 searchRows', () => {
  it('finds exercises by name, same query same answer', () => {
    const rows = searchRows(lib, 'squat');
    expect(rows.length).toBeGreaterThan(0);
    expect(rows[0]).toMatchObject({ id: expect.any(String), text: expect.any(String), meta: expect.any(String) });
    expect(searchRows(lib, '')).toEqual([]);
  });
  it('puts favourites first, starred', () => {
    const plain = searchRows(lib, 'squat');
    const fav = plain[3]!.id;
    const rows = searchRows(lib, 'squat', new Set([fav]));
    expect(rows[0]).toMatchObject({ id: fav, fav: true });
    expect(rows.slice(1).every((r) => !r.fav)).toBe(true);
  });
});

describe('6.4 warm-ups and the next-load hint', () => {
  const row = (weight: number, warmup?: true) => ({ weight, reps: 5, done: true, ...(warmup ? { t: 'w' as const } : {}) });
  it('numbers working sets only, and calls warm-up rows warm-ups', () => {
    const sets = [row(45, true), row(95, true), row(135), row(135)];
    expect(sets.map((_, j) => setLabel(sets, j))).toEqual(['Warm-up', 'Warm-up', 'Set 1', 'Set 2']);
  });
  it('names set types and numbers every row except warm-ups', () => {
    const sets = [{ ...row(45, true) }, row(135), { ...row(115), t: 'd' as const }, { ...row(135), t: 'f' as const }];
    expect(sets.map((_, j) => setLabel(sets, j))).toEqual(['Warm-up', 'Set 1', 'Drop 2', 'Failure 3']);
  });
  it('leaves warm-ups out of the workout volume', () => {
    const e = { ...makeEntry(lib, SQUAT, { sets: 2, reps: 5, load: 100, restSec: 60 }), sets: [row(45, true), row(100)] };
    expect(summaryView({ ...newSession('T', new Date()), exercises: [e] }).volume).toBe(500);
  });
  it('shows the hint only once two sessions are logged, with its reason', () => {
    const e = makeEntry(lib, SQUAT, { sets: 3, reps: '8-12', load: 100, restSec: 60 });
    const day = (date: string): Day => ({ ...emptyDay(date), training: [{ at: null, exercise: e.name, sets: [[100, 12], [100, 12], [100, 12]] }] });
    expect(hintLine([day('2026-01-01')], lib, e)).toBeNull();
    expect(hintLine([day('2026-01-01'), day('2026-01-05')], lib, e)).toMatch(/^Next: add load — /);
  });
});
