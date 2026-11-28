// 3.2 lift-progress — tests with invented data: sessions, records, progression hints
import { describe, expect, it } from 'vitest';
import { emptyDay, type Day, type SetEntry } from '../../0-core/0.1-data-model';
import { makeLibrary, resolveExercise } from '../../2-training/2.1-exercise-library';
import { liftHistory, personalRecords, progressionHint } from './index';

const lib = makeLibrary();
const id = (n: string) => resolveExercise(lib, n)!;
const BENCH = id('bench press'), PULLUP = id('pullups'), ASSIST = id('assisted pull-up machine'), PLANK = id('plank'), SQUAT = id('squat');
const day = (date: string, bw: number | null, ...ex: [string, SetEntry[]][]): Day => ({
  ...emptyDay(date), weight: { lb: bw, at: null }, training: ex.map(([exercise, sets]) => ({ at: null, exercise, sets })),
});
const bench = (date: string, ...sets: SetEntry[]) => day(date, null, ['bench press', sets]);

describe('3.2 liftHistory', () => {
  it('gives one session per day, oldest first, found by name or alias, with top set, volume and e1RM', () => {
    const h = liftHistory([bench('2030-01-08', [100, 5], [105, 3]), bench('2030-01-01', [95, 5], [95, 5]), day('2030-01-04', null, ['squat', [[100, 5]]])], lib, BENCH);
    expect(h.map((s) => s.date)).toEqual(['2030-01-01', '2030-01-08']);
    expect(h[1]).toMatchObject({ top: [105, 3], volume: 100 * 5 + 105 * 3, volumeBasis: 'load', kind: 'weight' });
    expect(h[1]!.e1rm).toBe(Math.round(Math.max(100 * (1 + 5 / 30), 105 * (1 + 3 / 30)) * 10) / 10);
  });

  it('picks the heaviest set, then the most reps, as the top set', () => {
    expect(liftHistory([bench('2030-01-01', [100, 5], [100, 8], [90, 12])], lib, BENCH)[0]!.top).toEqual([100, 8]);
  });

  it('joins two entries on one day, skips empty entries, and ignores suggestion-only names', () => {
    const d = day('2030-01-01', null, ['bench press', [[100, 5]]], ['Bench', [[100, 4]]], ['bench press', []], ['Bench Zottman Special', [[200, 1]]]);
    const h = liftHistory([d], lib, BENCH);
    expect(h).toHaveLength(1);
    expect(h[0]!.sets).toEqual([[100, 5], [100, 4]]);
    expect(liftHistory([day('2030-01-02', null, ['Bench Press (smith)', [[100, 5]]])], lib, BENCH)).toEqual([]);
  });

  it('computes Epley e1RM only for 1 to 12 reps, and not for zero weight', () => {
    const e = (...s: SetEntry[]) => liftHistory([bench('2030-01-01', ...s)], lib, BENCH)[0]!.e1rm;
    expect(e([100, 12])).toBe(140);
    expect(e([100, 13])).toBeNull();
    expect(e([100, 1])).toBe(103.3);
    expect(e([0, 10])).toBeNull();
    expect(e([100, 13], [90, 10])).toBe(120);
  });

  it('counts bodyweight sets with that day\'s body weight, or reps only when it is unknown', () => {
    const h = liftHistory([day('2030-01-01', 180, ['pullups', [[0, 8], [0, 6]]]), day('2030-01-08', null, ['pullups', [[0, 8], [10, 5]]])], lib, PULLUP);
    expect(h[0]).toMatchObject({ volume: 180 * 14, volumeBasis: 'bodyweight', e1rm: null, top: [0, 8] });
    expect(h[1]).toMatchObject({ volume: 13, volumeBasis: 'reps', top: [10, 5] });
  });

  it('treats assisted weight as assistance: lowest is the top set, volume uses the weight actually lifted, no e1RM', () => {
    const h = liftHistory([day('2030-01-01', 180, ['assisted pull-up machine', [[40, 8], [30, 6], [30, 8]]])], lib, ASSIST);
    expect(h[0]).toMatchObject({ top: [30, 8], volume: 140 * 8 + 150 * 6 + 150 * 8, volumeBasis: 'bodyweight', e1rm: null, kind: 'assisted' });
    expect(liftHistory([day('2030-01-08', null, ['assisted pull-up machine', [[40, 8]]])], lib, ASSIST)[0]).toMatchObject({ volume: 8, volumeBasis: 'reps' });
  });

  it('reports a timed lift in seconds, and a lift logged at zero load by reps, never as 0', () => {
    expect(liftHistory([day('2030-01-01', null, ['plank', [[0, 60], [0, 45]]])], lib, PLANK)[0]).toMatchObject({ volume: 105, volumeBasis: 'seconds', e1rm: null });
    expect(liftHistory([bench('2030-01-01', [0, 10], [0, 8])], lib, BENCH)[0]).toMatchObject({ volume: 18, volumeBasis: 'reps' });
  });

  it('returns nothing for an unknown exercise id or no history', () => {
    expect(liftHistory([bench('2030-01-01', [100, 5])], lib, 'nope')).toEqual([]);
    expect(liftHistory([], lib, BENCH)).toEqual([]);
    expect(liftHistory([bench('2030-01-01', [100, 5])], lib, SQUAT)).toEqual([]);
  });
});

describe('3.2 personalRecords', () => {
  const h = liftHistory([
    bench('2030-01-01', [100, 5], [100, 5]), bench('2030-01-08', [100, 6], [105, 3]),
    bench('2030-01-15', [105, 3], [100, 5]), bench('2030-01-22', [95, 12]),
  ], lib, BENCH);

  it('finds the best weight, reps at each weight, e1RM and volume, with the first date reached', () => {
    const p = personalRecords(h);
    expect(p.weight).toEqual({ value: 105, date: '2030-01-08' });
    expect(p.repsAtWeight).toEqual([
      { weight: 105, reps: 3, date: '2030-01-08' }, { weight: 100, reps: 6, date: '2030-01-08' }, { weight: 95, reps: 12, date: '2030-01-22' }]);
    expect(p.e1rm).toEqual({ value: 133, date: '2030-01-22' });   // 95 x 12 = 133
    expect(p.volume).toEqual({ value: 95 * 12, date: '2030-01-22', basis: 'load' });
  });

  it('is empty for no history and for zero-load lifts', () => {
    expect(personalRecords([])).toEqual({ weight: null, repsAtWeight: [], e1rm: null, volume: null });
    const z = liftHistory([day('2030-01-01', null, ['pullups', [[0, 8]]])], lib, PULLUP);
    expect(personalRecords(z).weight).toBeNull();
    expect(personalRecords(z).repsAtWeight).toEqual([{ weight: 0, reps: 8, date: '2030-01-01' }]);
  });

  it('inverts for assisted lifts: the least assistance is the record', () => {
    const a = liftHistory([day('2030-01-01', 180, ['assisted pull-up machine', [[40, 8]]]), day('2030-01-08', 180, ['assisted pull-up machine', [[30, 5]]])], lib, ASSIST);
    expect(personalRecords(a).weight).toEqual({ value: 30, date: '2030-01-08' });
    expect(personalRecords(a).repsAtWeight.map((r) => r.weight)).toEqual([30, 40]);
    expect(personalRecords(a).e1rm).toBeNull();
  });

  it('compares volume only between sessions measured the same way', () => {
    const mixed = liftHistory([day('2030-01-01', 180, ['pullups', [[0, 20]]]), day('2030-01-08', null, ['pullups', [[0, 30]]])], lib, PULLUP);
    expect(personalRecords(mixed).volume).toEqual({ value: 30, date: '2030-01-08', basis: 'reps' });
  });
});

describe('3.2 progressionHint', () => {
  const t = { sets: 3, reps: '8-12' };
  const hint = (sess: [string, SetEntry[]][], target: { sets: number; reps: number | string } = t) => progressionHint(liftHistory(sess.map(([d, s]) => bench(d, ...s)), lib, BENCH), target);
  const sets = (w: number, ...r: number[]): SetEntry[] => r.map((x) => [w, x]);

  it('adds load after two sessions at the top of the range on every set at the same weight', () => {
    const h = hint([['2030-01-01', sets(60, 12, 12, 12)], ['2030-01-08', sets(60, 12, 12, 13)]]);
    expect(h.hint).toBe('add load');
    expect(h.reason).toMatch(/last two sessions/i);
    expect(h.reason).toMatch(/60/);
    expect(h.reason).toMatch(/8-12/);
  });

  it('holds when only one session hit the top, or the weight changed, or a set was short', () => {
    expect(hint([['2030-01-01', sets(60, 10, 10, 10)], ['2030-01-08', sets(60, 12, 12, 12)]]).hint).toBe('hold');
    expect(hint([['2030-01-01', sets(57.5, 12, 12, 12)], ['2030-01-08', sets(60, 12, 12, 12)]]).hint).toBe('hold');
    expect(hint([['2030-01-01', sets(60, 12, 12, 12)], ['2030-01-08', sets(60, 12, 12, 11)]]).hint).toBe('hold');
    expect(hint([['2030-01-01', sets(60, 12, 12, 12)], ['2030-01-08', sets(60, 12, 12)]]).hint).toBe('hold');
  });

  it('holds with a reason when there is too little history', () => {
    expect(hint([]).hint).toBe('hold');
    expect(hint([['2030-01-01', sets(60, 12, 12, 12)]]).reason).toMatch(/fewer than two/i);
  });

  it('drops back after two stalls in a row, with the numbers in the reason', () => {
    const h = hint([['2030-01-01', sets(60, 10, 9, 8)], ['2030-01-08', sets(60, 9, 8, 8)], ['2030-01-15', sets(60, 8, 8, 8)]]);
    expect(h.hint).toBe('drop back');
    expect(h.reason).toMatch(/2030-01-08/);
    expect(h.reason).toMatch(/2030-01-15/);
  });

  it('does not drop back when the last session improved, and add load wins over drop back', () => {
    expect(hint([['2030-01-01', sets(60, 10, 9, 8)], ['2030-01-08', sets(60, 8, 8, 8)], ['2030-01-15', sets(60, 10, 9, 9)]]).hint).toBe('hold');
    expect(hint([['2030-01-01', sets(60, 12, 12, 12)], ['2030-01-08', sets(60, 12, 12, 12)], ['2030-01-15', sets(60, 12, 12, 12)]]).hint).toBe('add load');
  });

  it('reads the top of a single number target', () => {
    expect(hint([['2030-01-01', sets(60, 5, 5, 5)], ['2030-01-08', sets(60, 5, 5, 5)]], { sets: 3, reps: 5 }).hint).toBe('add load');
  });

  it('progresses bodyweight lifts by reps, then suggests added weight', () => {
    const p = (...r: number[][]) => liftHistory(r.map((reps, i) => day(`2030-01-0${i + 1}`, 180, ['pullups', reps.map((x): SetEntry => [0, x])])), lib, PULLUP);
    expect(progressionHint(p([10, 9, 8], [10, 10, 9]), t).hint).toBe('hold');
    const up = progressionHint(p([12, 12, 12], [12, 12, 12]), t);
    expect(up.hint).toBe('add load');
    expect(up.reason).toMatch(/bodyweight|harder/i);
  });

  it('for assisted lifts: reduce assistance at the top twice, hold (never add assistance) after two stalls', () => {
    const a = (...r: [number, number[]][]) => liftHistory(r.map(([w, reps], i) => day(`2030-01-0${i + 1}`, 180, ['assisted pull-up machine', reps.map((x): SetEntry => [w, x])])), lib, ASSIST);
    const up = progressionHint(a([30, [12, 12, 12]], [30, [12, 12, 12]]), t);
    expect(up.hint).toBe('reduce assistance');
    expect(up.reason).toMatch(/30/);
    const stalled = progressionHint(a([30, [10, 9, 8]], [30, [9, 8, 8]], [30, [8, 8, 8]]), t);
    expect(stalled.hint).toBe('hold');
    expect(stalled.reason).toMatch(/no progress/i);
    expect(stalled.reason).toMatch(/30 assist/);
    expect(progressionHint(a([40, [10, 9, 8]], [30, [8, 8, 8]]), t).hint).toBe('hold');   // less assistance counts as progress
  });

  it('holds for timed lifts, saying why', () => {
    const h = progressionHint(liftHistory([day('2030-01-01', null, ['plank', [[0, 60]]]), day('2030-01-08', null, ['plank', [[0, 70]]])], lib, PLANK), t);
    expect(h.hint).toBe('hold');
    expect(h.reason).toMatch(/timed/i);
  });
});
