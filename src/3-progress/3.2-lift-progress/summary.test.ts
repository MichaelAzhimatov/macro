// 3.2 lift-progress — tests for the per-window summary used by reviews and the Progress screen
import { describe, expect, it } from 'vitest';
import { emptyDay, type Day, type SetEntry } from '../../0-core/0.1-data-model';
import { makeLibrary } from '../../2-training/2.1-exercise-library';
import { liftSummaries } from './index';

const lib = makeLibrary();
const day = (date: string, ...ex: [string, SetEntry[]][]): Day => ({ ...emptyDay(date), training: ex.map(([exercise, sets]) => ({ at: null, exercise, sets })) });
const win = { from: '2030-01-15', to: '2030-01-28' };
const days = [
  day('2030-01-02', ['bench press', [[100, 8], [100, 8]]]),                                 // before the window: sets old records
  day('2030-01-16', ['bench press', [[100, 9], [100, 9]]], ['squat', [[120, 5]]]),
  day('2030-01-23', ['bench press', [[105, 6], [100, 8]]]),
  day('2030-01-30', ['bench press', [[200, 1]]]),                                           // after the window: ignored
];

describe('3.2 liftSummaries', () => {
  const s = liftSummaries(days, lib, win);

  it('has one entry per lift trained in the window, with only that window\'s sessions', () => {
    expect(s.map((x) => x.exercise)).toEqual(['Barbell Bench Press - Medium Grip', 'Barbell Squat']);
    expect(s[0]!.sessions.map((x) => x.date)).toEqual(['2030-01-16', '2030-01-23']);
    expect(s[1]!.sessions).toHaveLength(1);
  });

  it('gives the latest top set and the best e1RM in the window', () => {
    expect(s[0]!.topSet).toEqual([105, 6]);
    expect(s[0]!.e1rm).toBe(130);          // 100 x 9, earlier in the window, beats 105 x 6
    expect(s[1]!.e1rm).toBe(140);          // 120 x 5
  });

  it('reports only records set inside the window, judged against everything before it', () => {
    const r = s[0]!.records;
    expect(r.weight).toEqual({ value: 105, date: '2030-01-23' });
    expect(r.repsAtWeight).toEqual([{ weight: 105, reps: 6, date: '2030-01-23' }, { weight: 100, reps: 9, date: '2030-01-16' }]);
    expect(r.e1rm).toEqual({ value: 130, date: '2030-01-16' });
    expect(r.volume).toEqual({ value: 1800, date: '2030-01-16', basis: 'load' });
  });

  it('leaves out a record that was not beaten in the window', () => {
    const old = [day('2030-01-02', ['squat', [[130, 5]]]), day('2030-01-16', ['squat', [[120, 5]]])];
    const r = liftSummaries(old, lib, win)[0]!.records;
    expect(r.weight).toBeNull();
    expect(r.e1rm).toBeNull();
    expect(r.repsAtWeight).toEqual([{ weight: 120, reps: 5, date: '2030-01-16' }]);
  });

  it('gives a hint only when a routine target is known, and never uses days after the window', () => {
    expect(s[0]!.hint).toBeNull();
    expect(s[0]!.reason).toBeNull();
    const withTarget = liftSummaries(days, lib, win, () => ({ sets: 2, reps: '8-9' }))[0]!;
    expect(withTarget.hint).toBe('hold');
    expect(withTarget.reason).toMatch(/2030-01-23/);
    expect(withTarget.reason).not.toMatch(/200/);
  });

  it('is empty when nothing was trained in the window', () => {
    expect(liftSummaries(days, lib, { from: '2030-02-01', to: '2030-02-14' })).toEqual([]);
    expect(liftSummaries([], lib, win)).toEqual([]);
  });

  it('ignores names that are only suggestions', () => {
    expect(liftSummaries([day('2030-01-16', ['Bench Press (smith)', [[100, 8]]])], lib, win)).toEqual([]);
  });
});
