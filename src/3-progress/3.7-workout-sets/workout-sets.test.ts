// 3.7 workout-sets — tests with invented data: rows, session points, and the plain-words queries over them
import { describe, expect, it } from 'vitest';
import { emptyDay, type Day, type SetEntry } from '../../0-core/0.1-data-model';
import { makeLibrary, resolveExercise } from '../../2-training/2.1-exercise-library';
import { average, change, sessionPoints, setRows, trend, unitOf, weeklyTotals } from './index';

const lib = makeLibrary();
const id = (n: string) => resolveExercise(lib, n)!;
const BENCH = id('bench press'), PULLUP = id('pullups'), ASSIST = id('assisted pull-up machine'), PLANK = id('plank');
type Ex = [name: string, sets: SetEntry[], variant?: string];
const day = (date: string, bw: number | null, session: string | null, ...ex: Ex[]): Day => ({
  ...emptyDay(date), weight: { lb: bw, at: null },
  session: session ? { name: session, start: null, end: null, minutes: null } : null,
  training: ex.map(([exercise, sets, variant]) => ({ at: null, exercise, sets, ...(variant ? { variant } : {}) })),
});
const benchDays = (loads: number[]) => loads.map((w, i) => day(`2026-10-${String(3 + i * 7).padStart(2, '0')}`, 180, 'A', ['bench press', [[w, 8], [w, 6]]]));
const points = (loads: number[]) => sessionPoints(setRows(benchDays(loads), lib).rows, BENCH);

describe('3.7 setRows', () => {
  const { rows, skipped } = setRows([day('2026-11-02', 180, 'Training A', ['bench press', [[185, 8], [185, 6]]], ['Pullups', [[0, 10]]], ['plank', [[0, 60]]], ['mystery lift', [[50, 5]]], ['bench press', [[175, 10]]])], lib);

  it('makes one row per set with the library name, kind, session and numbering', () => {
    const b = rows.filter((r) => r.exercise_id === BENCH);
    expect(b.map((r) => [r.set_no, r.load, r.reps])).toEqual([[1, 185, 8], [2, 185, 6], [3, 175, 10]]);   // a second entry the same day carries on numbering
    expect(b[0]).toMatchObject({ date: '2026-11-02', exercise: 'Barbell Bench Press - Medium Grip', variant: null, kind: 'weight', session: 'Training A', volume: 1480 });
    expect(b[0]!.e1rm).toBeCloseTo(234.3, 1);
  });
  it('resolves aliases and uses the day weight for bodyweight volume', () => {
    const p = rows.find((r) => r.exercise_id === PULLUP)!;
    expect(p).toMatchObject({ kind: 'bodyweight', volume: 1800, e1rm: null });
  });
  it('keeps timed work in seconds and skips names that are not confirmed, counting them', () => {
    expect(rows.find((r) => r.exercise_id === PLANK)).toMatchObject({ kind: 'timed', reps: 60, volume: 60 });
    expect(skipped).toBe(1);
  });
  it('keeps a variant apart from the plain lift', () => {
    const r = setRows([day('2026-11-02', 180, null, ['bench press', [[135, 5]], 'Tempo'], ['bench press', [[185, 5]]])], lib).rows;
    expect(r.map((x) => x.variant)).toEqual(['tempo', null]);
    expect(sessionPoints(r, BENCH).map((p) => p.topLoad)).toEqual([185]);
    expect(sessionPoints(r, BENCH, 'tempo').map((p) => p.topLoad)).toEqual([135]);
  });
});

describe('3.7 sessionPoints', () => {
  it('draws one point per date: top set, total reps, volume, best e1RM', () => {
    const [p] = sessionPoints(setRows([day('2026-11-02', 180, null, ['bench press', [[185, 6], [185, 8], [175, 10]]])], lib).rows, BENCH);
    expect(p).toMatchObject({ date: '2026-11-02', topLoad: 185, topReps: 8, totalReps: 24, volume: 185 * 14 + 1750, kind: 'weight' });
    expect(p!.e1rm).toBeCloseTo(185 * (1 + 8 / 30), 1);
    expect(p!.sets).toEqual([[185, 6], [185, 8], [175, 10]]);
  });
  it('is oldest first and ignores other exercises', () => {
    const rows = setRows([day('2026-11-09', 180, null, ['bench press', [[185, 5]]], ['plank', [[0, 60]]]), day('2026-11-02', 180, null, ['bench press', [[180, 5]]])], lib).rows;
    expect(sessionPoints(rows, BENCH).map((p) => p.date)).toEqual(['2026-11-02', '2026-11-09']);
  });
  it('for an assisted lift the top set is the least assistance', () => {
    const [p] = sessionPoints(setRows([day('2026-11-02', 180, null, ['assisted pull-up machine', [[50, 8], [40, 6]]])], lib).rows, ASSIST);
    expect(p).toMatchObject({ topLoad: 40, topReps: 6, kind: 'assisted' });
  });
});

describe('3.7 queries', () => {
  it('change: first to last, absolute and percent', () => {
    expect(change(points([100, 110, 120]), 'load')).toEqual({ from: '2026-10-03', first: 100, last: 120, abs: 20, pct: 20, sessions: 3 });
    expect(change(points([100]), 'load')).toBeNull();
  });
  it('average over everything or from a date', () => {
    expect(average(points([100, 110, 120]), 'load')).toBe(110);
    expect(average(points([100, 110, 120]), 'load', '2026-10-10')).toBe(115);
    expect(average([], 'load')).toBeNull();
  });
  it('weeklyTotals: Monday weeks, total volume and sessions, timed work left out of volume', () => {
    const rows = setRows([
      day('2026-11-02', 180, null, ['bench press', [[100, 10]]], ['plank', [[0, 60]]]),   // Monday
      day('2026-11-08', 180, null, ['bench press', [[100, 10]]]),                          // Sunday, same week
      day('2026-11-09', 180, null, ['bench press', [[110, 10]]]),                          // next Monday
    ], lib).rows;
    expect(weeklyTotals(rows, 'volume')).toEqual([{ week: '2026-11-02', total: 2000, sessions: 2, uncounted: 0 }, { week: '2026-11-09', total: 1100, sessions: 1, uncounted: 0 }]);
    expect(weeklyTotals(rows, 'sets').map((w) => w.total)).toEqual([3, 1]);
  });
  it('trend in words: up, down, flat, with the numbers', () => {
    expect(trend(points([100, 110, 120]), 'load')).toEqual({ direction: 'up', text: '+20 lb since 3 Oct, 3 sessions' });
    expect(trend(points([120, 110, 100]), 'load')).toEqual({ direction: 'down', text: '-20 lb since 3 Oct, 3 sessions' });
    const flat = trend(points([100, 101, 100.5]), 'load');
    expect(flat.direction).toBe('flat');
    expect(flat.text).toMatch(/^Flat: 100 .* 100\.5 lb since 3 Oct, 3 sessions$/);
  });
  it('trend with one session or none says so, and chart-free numbers only', () => {
    expect(trend(points([100]), 'load')).toEqual({ direction: 'flat', text: '1 session so far: 100 lb' });
    expect(trend([], 'load')).toEqual({ direction: 'flat', text: '' });
  });
  it('assisted lifts flip: less assistance is up, and the words say so', () => {
    const p = (a: number[]) => sessionPoints(setRows(a.map((w, i) => day(['2026-10-03', '2026-10-10'][i]!, 180, null, ['assisted pull-up machine', [[w, 8]]])), lib).rows, ASSIST);
    expect(trend(p([50, 40]), 'load')).toEqual({ direction: 'up', text: '-10 lb assistance since 3 Oct, 2 sessions (less is stronger)' });
    expect(trend(p([40, 50]), 'load')).toEqual({ direction: 'down', text: '+10 lb assistance since 3 Oct, 2 sessions (more help)' });
  });
  it('bodyweight lifts chart total reps; metrics without data (e1RM on pull-ups) are empty', () => {
    const p = sessionPoints(setRows([day('2026-11-02', 180, null, ['Pullups', [[0, 10], [0, 8]]]), day('2026-11-09', 180, null, ['Pullups', [[0, 10], [0, 10]]])], lib).rows, PULLUP);
    expect(trend(p, 'reps')).toEqual({ direction: 'up', text: '+2 reps since 2 Nov, 2 sessions' });
    expect(trend(p, 'e1rm')).toEqual({ direction: 'flat', text: '' });
  });
});

describe('3.7 body weight and volume basis', () => {
  const pull = (date: string, bw: number | null, reps = 10) => day(date, bw, null, ['pullups', [[0, reps]]]);
  it('uses the latest weigh-in on or before the day, else the earliest after; every row is lb', () => {
    const rows = setRows([pull('2026-10-03', null), pull('2026-10-10', 180), pull('2026-10-17', null), pull('2026-10-24', 176)], lib).rows;
    expect(rows.map((r) => [r.date, r.volume, r.basis])).toEqual([
      ['2026-10-03', 1800, 'lb'],   // none before: the earliest after (180)
      ['2026-10-10', 1800, 'lb'],   // its own weigh-in
      ['2026-10-17', 1800, 'lb'],   // the latest before (180), not the later 176
      ['2026-10-24', 1760, 'lb'],
    ]);
  });
  it('gives one smooth lb series across days with and without a weigh-in', () => {
    const pts = sessionPoints(setRows([pull('2026-10-03', null), pull('2026-10-10', 180), pull('2026-10-17', null)], lib).rows, PULLUP);
    expect(pts.map((p) => [p.volume, p.basis])).toEqual([[1800, 'lb'], [1800, 'lb'], [1800, 'lb']]);
    expect(unitOf('bodyweight', 'volume', 'lb')).toBe('lb');
  });
  it('with one weigh-in after every workout, all those days use it', () => {
    const rows = setRows([pull('2026-10-03', null), pull('2026-10-10', null), pull('2026-10-17', null), day('2026-10-24', 175, null)], lib).rows;
    expect(rows.map((r) => [r.volume, r.basis])).toEqual([[1750, 'lb'], [1750, 'lb'], [1750, 'lb']]);
  });
  it('falls back to reps, marked as such, only when the log has no weigh-in at all', () => {
    const rows = setRows([pull('2026-10-03', null, 8), day('2026-10-10', null, null, ['assisted pull-up machine', [[40, 6]]]), day('2026-10-10', null, null, ['bench press', [[100, 5]]])], lib).rows;
    expect(rows.map((r) => [r.kind, r.volume, r.basis])).toEqual([['bodyweight', 8, 'reps'], ['assisted', 6, 'reps'], ['weight', 500, 'lb']]);
    expect(unitOf('bodyweight', 'volume', 'reps')).toBe('reps');
  });
  it('never adds rows of different basis: weekly totals use lb rows and count the days left out', () => {
    const rows = setRows([day('2026-11-02', null, null, ['bench press', [[100, 10]]], ['Pullups', [[0, 10]]])], lib).rows;   // no weigh-in anywhere
    expect(weeklyTotals(rows, 'volume')).toEqual([{ week: '2026-11-02', total: 1000, sessions: 1, uncounted: 1 }]);
  });
  it('timed holds are seconds, never lb', () => {
    expect(unitOf('timed', 'volume', 'lb')).toBe('s');
    expect(unitOf('timed', 'reps', 'lb')).toBe('s');
    expect(setRows([day('2026-11-02', 180, null, ['plank', [[0, 60]]])], lib).rows[0]).toMatchObject({ basis: 'seconds', volume: 60 });
  });
  it('a zero-load weight lift has 0 volume', () => {
    expect(setRows([day('2026-11-02', 180, null, ['bench press', [[0, 10]]])], lib).rows[0]).toMatchObject({ volume: 0, basis: 'lb' });
  });
});

describe('3.7 calendar weeks', () => {
  const rows = setRows([day('2026-11-02', 180, null, ['bench press', [[100, 10]]]), day('2026-11-23', 180, null, ['bench press', [[110, 10]]])], lib).rows;
  it('can list every week up to a date, empty weeks as zero', () => {
    const w = weeklyTotals(rows, 'volume', { to: '2026-11-25', weeks: 4 });
    expect(w).toEqual([
      { week: '2026-11-02', total: 1000, sessions: 1, uncounted: 0 }, { week: '2026-11-09', total: 0, sessions: 0, uncounted: 0 },
      { week: '2026-11-16', total: 0, sessions: 0, uncounted: 0 }, { week: '2026-11-23', total: 1100, sessions: 1, uncounted: 0 },
    ]);
  });
  it('leaves out weeks older than the window', () => {
    expect(weeklyTotals(rows, 'volume', { to: '2026-11-25', weeks: 1 }).map((x) => x.week)).toEqual(['2026-11-23']);
  });
});

describe('3.7 trend from zero', () => {
  const pts = (ys: number[], ex = 'Pullups') => sessionPoints(setRows(ys.map((r, i) => day(['2026-10-03', '2026-10-10', '2026-10-17'][i]!, 180, null, [ex, [[ex === 'Pullups' ? 0 : r, ex === 'Pullups' ? r : 8]]])), lib).rows, ex === 'Pullups' ? PULLUP : ASSIST);
  it('is flat only when the move is under 2 % of the larger value', () => {
    expect(trend(pts([100, 101]), 'volume').direction).toBe('flat');
    expect(trend(sessionPoints(setRows([day('2026-10-03', 180, null, ['bench press', [[0, 8]]]), day('2026-10-10', 180, null, ['bench press', [[0, 8]]])], lib).rows, BENCH), 'load').direction).toBe('flat');   // 0 to 0
  });
  it('0 to something is up, with no percentage', () => {
    const p = sessionPoints(setRows([day('2026-10-03', 180, null, ['bench press', [[0, 8]]]), day('2026-10-10', 180, null, ['bench press', [[110, 8]]])], lib).rows, BENCH);
    expect(trend(p, 'load')).toEqual({ direction: 'up', text: '+110 lb since 3 Oct, 2 sessions' });
    expect(change(p, 'load')).toMatchObject({ first: 0, last: 110, abs: 110, pct: null });
  });
  it('assisted 0 to 30 is down: more help', () => {
    expect(trend(pts([0, 30], 'assisted pull-up machine'), 'load')).toEqual({ direction: 'down', text: '+30 lb assistance since 3 Oct, 2 sessions (more help)' });
  });
});
