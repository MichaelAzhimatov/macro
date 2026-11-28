// 6.8 section-screens — tests for the Lifts list view-model (no DOM)
import { describe, expect, it } from 'vitest';
import { emptyDay, type Day, type SetEntry } from '../../0-core/0.1-data-model/index';
import { makeLibrary } from '../../2-training/2.1-exercise-library/index';
import { liftsView, progressView } from './index';

const lib = makeLibrary();
const day = (date: string, bw: number | null, ...ex: [string, SetEntry[]][]): Day =>
  ({ ...emptyDay(date), weight: { lb: bw, at: null }, training: ex.map(([exercise, sets]) => ({ at: null, exercise, sets })) });
const TODAY = '2030-02-10';
const days = [
  day('2030-01-05', null, ['bench press', [[95, 8]]]),                            // older than 28 days
  day('2030-01-20', 180, ['bench press', [[100, 8], [100, 8]]], ['pullups', [[0, 9], [0, 8]]]),
  day('2030-02-03', 180, ['bench press', [[100, 9], [100, 9], [100, 9]]], ['plank', [[0, 60]]], ['assisted pull-up machine', [[30, 8]]]),
];

describe('6.8 liftsView', () => {
  const v = liftsView(days, lib, TODAY);

  it('lists each lift trained in the last 28 days, with its latest top set and a hint word', () => {
    expect(v.rows.map((r) => r.text)).toEqual(['Assisted Pull-Up Machine', 'Barbell Bench Press - Medium Grip', 'Plank', 'Pullups']);
    const bench = v.rows[1]!;
    expect(bench.meta).toBe('100 x 9 · hold');
    expect(v.rows[0]!.meta).toMatch(/^30 assist x 8 · /);
    expect(v.rows[2]!.meta).toMatch(/^60 s · /);
    expect(v.rows[3]!.meta).toMatch(/^8 reps? · |^9 reps/);
    expect(v.empty).toBeNull();
  });

  it('says the target is assumed, since no routine is wired in yet', () => {
    expect(v.rows[1]!.reason).toMatch(/^Assuming 3 x 8-12\./);
  });

  it('expands to the sessions (newest first) and the records set in the window', () => {
    const bench = v.rows[1]!;
    expect(bench.sessions).toEqual([{ date: '2030-02-03', text: '100 x 9, 100 x 9, 100 x 9' }, { date: '2030-01-20', text: '100 x 8, 100 x 8' }]);
    expect(bench.records.join(' | ')).toMatch(/Best weight 100 .*2030-01-20/);
    expect(bench.records.join(' | ')).toMatch(/Best e1RM/);
  });

  it('has an empty state, and ignores lifts outside the window', () => {
    expect(liftsView([], lib, TODAY)).toEqual({ rows: [], empty: 'No lifts logged in the last 28 days' });
    expect(liftsView(days, lib, '2030-04-30').rows).toEqual([]);
  });

  it('is part of the progress view when a library is given', () => {
    expect(progressView(days, [], TODAY, lib).lifts.rows).toHaveLength(4);
    expect(progressView(days, [], TODAY).lifts.rows).toEqual([]);
  });
});
