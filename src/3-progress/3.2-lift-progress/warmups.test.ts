// 3.2 lift-progress — tests: warm-up sets never count toward history, volume, records, hints or the summary
import { describe, expect, it } from 'vitest';
import { emptyDay, type Day, type SetEntry } from '../../0-core/0.1-data-model';
import { makeLibrary } from '../../2-training/2.1-exercise-library';
import { liftHistory, liftSummaries, personalRecords, progressionHint } from './index';

const lib = makeLibrary();
const SQUAT = lib.all.find((e) => e.name === 'Barbell Squat')!.id;
const day = (date: string, sets: SetEntry[]): Day => ({ ...emptyDay(date), training: [{ at: null, exercise: 'Barbell Squat', sets }] });
const WU: SetEntry[] = [[45, 10, 'a', { t: 'w' }], [135, 5, 'b', { t: 'w' }], [185, 3, 'c', { t: 'w' }]];
const work = (id: string): SetEntry[] => [[225, 5, `${id}1`], [225, 5, `${id}2`, { t: 'f' }]];

describe('3.2 warm-ups are not counted', () => {
  const days = [day('2026-01-05', [...WU, ...work('x')]), day('2026-01-12', [...WU, ...work('y')])];
  it('history keeps working sets only: top set, volume and e1RM come from them', () => {
    const [h] = liftHistory(days, lib, SQUAT);
    expect(h!.sets).toHaveLength(2);
    expect(h!.top).toEqual([225, 5, 'x1']);
    expect(h!.volume).toBe(2250);
    expect(h!.e1rm).toBeCloseTo(225 * (1 + 5 / 30));
  });
  it('a day with only warm-ups is no session at all', () => {
    expect(liftHistory([day('2026-01-05', WU)], lib, SQUAT)).toEqual([]);
    expect(liftSummaries([day('2026-01-05', WU)], lib, { from: '2026-01-01', to: '2026-01-31' })).toEqual([]);
  });
  it('records and the next-load hint ignore them', () => {
    expect(personalRecords(liftHistory(days, lib, SQUAT)).weight?.value).toBe(225);
    const h = progressionHint(liftHistory(days, lib, SQUAT), { sets: 2, reps: 5 });
    expect(h.reason).not.toMatch(/45|135|185/);
  });
});
