// 3.2 lift-progress — tests for the progression hint, with invented sessions
import { describe, expect, it } from 'vitest';
import { emptyDay, type Day, type SetEntry } from '../../0-core/0.1-data-model';
import { makeLibrary, resolveExercise } from '../../2-training/2.1-exercise-library';
import { liftHistory, progressionHint } from './index';

const lib = makeLibrary();
const id = (n: string) => resolveExercise(lib, n)!;
const day = (date: string, name: string, sets: SetEntry[], bw: number | null = null): Day =>
  ({ ...emptyDay(date), weight: { lb: bw, at: null }, training: [{ at: null, exercise: name, sets }] });
const t = { sets: 3, reps: '8-12' };
const sets = (w: number, ...r: number[]): SetEntry[] => r.map((x) => [w, x]);
const date = (i: number) => `2030-01-${String(i + 1).padStart(2, '0')}`;
const hint = (sess: SetEntry[][], target: { sets: number; reps: number | string } = t) =>
  progressionHint(liftHistory(sess.map((s, i) => day(date(i), 'bench press', s)), lib, id('bench press')), target);

describe('3.2 progressionHint: the earned increase', () => {
  it('adds load after two sessions at the top of the range on every working set', () => {
    const h = hint([sets(60, 12, 12, 12), sets(60, 12, 12, 13)]);
    expect(h.hint).toBe('add load');
    expect(h.reason).toMatch(/last two sessions/i);
    expect(h.reason).toMatch(/60 x 12\/12\/12/);
    expect(h.reason).toMatch(/60 x 12\/12\/13/);
    expect(h.reason).toMatch(/8-12/);
  });

  it('judges working sets only: warm-ups at a lighter weight do not count against it', () => {
    const warm: SetEntry[] = [[45, 10], [100, 12], [100, 12], [100, 12]];
    const h = hint([warm, warm]);
    expect(h.hint).toBe('add load');
    expect(h.reason).toMatch(/working sets/i);
    expect(h.reason).toMatch(/100 x 12\/12\/12/);
    expect(h.reason).not.toMatch(/45/);
  });

  it('needs at least the target number of working sets at the top', () => {
    expect(hint([sets(100, 12, 12), sets(100, 12, 12)]).hint).not.toBe('add load');
    expect(hint([sets(100, 12, 12, 12, 9), sets(100, 12, 12, 12, 10)]).hint).toBe('add load');   // an extra short set is fine
    expect(hint([sets(100, 12, 12, 11), sets(100, 12, 12, 12)]).hint).toBe('hold');
  });

  it('reads the top of a single-number target', () => {
    expect(hint([sets(60, 5, 5, 5), sets(60, 5, 5, 5)], { sets: 3, reps: 5 }).hint).toBe('add load');
  });

  it('is one good session short of an increase: hold, saying so', () => {
    const h = hint([sets(60, 10, 10, 10), sets(60, 12, 12, 12)]);
    expect(h.hint).toBe('hold');
    expect(h.reason).toMatch(/one more session/i);
  });

  it('holds with a reason when there is too little history', () => {
    expect(hint([]).hint).toBe('hold');
    expect(hint([sets(60, 12, 12, 12)]).reason).toMatch(/fewer than two/i);
  });
});

describe('3.2 progressionHint: holding and dropping back', () => {
  it('the same load, reps inside the range and not improving, is a hold', () => {
    const h = hint([sets(100, 10, 10, 10), sets(100, 10, 10, 10)]);
    expect(h.hint).toBe('hold');
    expect(h.reason).toBe('Same as last time at 100 — aim for one more rep.');
    expect(hint([sets(100, 10, 9, 8), sets(100, 9, 8, 8), sets(100, 8, 8, 8)]).hint).toBe('hold');   // never below 8
  });

  it('notes improving or slipping reps at the same weight', () => {
    expect(hint([sets(100, 9, 9, 9), sets(100, 10, 10, 10)]).reason).toMatch(/improving|up from/i);
    expect(hint([sets(100, 10, 10, 10), sets(100, 9, 9, 9)]).reason).toMatch(/fewer reps than last time/i);
  });

  it('drops back only after two sessions at one weight that both fell below the range or missed the sets', () => {
    const below = hint([sets(100, 7, 7, 6), sets(100, 7, 6, 6)]);
    expect(below.hint).toBe('drop back');
    expect(below.reason).toMatch(/100 x 7\/7\/6/);
    expect(below.reason).toMatch(/100 x 7\/6\/6/);
    expect(below.reason).toMatch(/2030-01-01/);
    expect(hint([sets(60, 10, 10), sets(60, 10, 9)]).hint).toBe('drop back');   // only two sets, target is three
    expect(hint([sets(100, 7, 7, 6), sets(100, 8, 8, 8)]).hint).not.toBe('drop back');
    expect(hint([sets(100, 6, 6, 6), sets(100, 7, 7, 7)]).hint).toBe('hold');   // below the range but improving
  });

  it('a session at a lower weight is a deliberate change, never a stall, and the reason quotes each weight', () => {
    const h = hint([sets(100, 10, 9, 8), sets(90, 10, 10, 10)]);
    expect(h.hint).toBe('hold');
    expect(h.reason).toMatch(/100/);
    expect(h.reason).toMatch(/90/);
    expect(hint([sets(100, 7, 7, 6), sets(100, 7, 6, 6), sets(90, 6, 6, 6)]).hint).toBe('hold');
    expect(hint([sets(100, 8, 8, 8), sets(100, 8, 8, 8), sets(90, 8, 8, 8)]).reason).toMatch(/90/);
  });

  it('a heavier session is progress, not a stall', () => {
    expect(hint([sets(100, 7, 7, 6), sets(105, 6, 6, 6)]).hint).toBe('hold');
  });
});

describe('3.2 progressionHint: other kinds of lift', () => {
  const lifts = (name: string, rows: SetEntry[][], bw: number | null = 180) =>
    liftHistory(rows.map((s, i) => day(date(i), name, s, bw)), lib, id(name));

  it('progresses bodyweight lifts by reps, then suggests added weight', () => {
    expect(progressionHint(lifts('pullups', [sets(0, 10, 9, 8), sets(0, 10, 10, 9)]), t).hint).toBe('hold');
    const up = progressionHint(lifts('pullups', [sets(0, 12, 12, 12), sets(0, 12, 12, 12)]), t);
    expect(up.hint).toBe('add load');
    expect(up.reason).toMatch(/bodyweight|harder/i);
  });

  it('assisted lifts: reduce assistance at the top twice, and hold (never add assistance) after two failures', () => {
    const name = 'assisted pull-up machine';
    const up = progressionHint(lifts(name, [sets(30, 12, 12, 12), sets(30, 12, 12, 12)]), t);
    expect(up.hint).toBe('reduce assistance');
    expect(up.reason).toMatch(/30 assist/);
    const stalled = progressionHint(lifts(name, [sets(30, 7, 7, 6), sets(30, 7, 6, 6)]), t);
    expect(stalled.hint).toBe('hold');
    expect(stalled.reason).toMatch(/no progress/i);
    expect(stalled.reason).toMatch(/30 assist/);
    expect(progressionHint(lifts(name, [sets(40, 10, 9, 8), sets(30, 8, 8, 8)]), t).hint).toBe('hold');
    expect(progressionHint(lifts(name, [sets(30, 10, 10, 10), sets(40, 10, 10, 10)]), t).reason).toMatch(/40/);
  });

  it('assisted at zero assistance hitting the top twice is done with the machine', () => {
    const h = progressionHint(lifts('assisted pull-up machine', [sets(0, 12, 12, 12), sets(0, 12, 12, 12)]), t);
    expect(h.hint).toBe('add load');
    expect(h.reason).toBe('No assistance needed — move to bodyweight or a harder variation.');
  });

  it('holds for timed lifts, saying why', () => {
    const h = progressionHint(lifts('plank', [sets(0, 60), sets(0, 70)], null), t);
    expect(h.hint).toBe('hold');
    expect(h.reason).toMatch(/timed/i);
  });
});
