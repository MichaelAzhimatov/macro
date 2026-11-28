// 6.13 exercise-progress — tests for the pure view-model (no DOM), invented data
import { describe, expect, it } from 'vitest';
import { emptyDay, type Day, type SetEntry } from '../../0-core/0.1-data-model';
import { makeLibrary, resolveExercise } from '../../2-training/2.1-exercise-library';
import { sessionPoints, setRows } from '../../3-progress/3.7-workout-sets';
import { availableMetrics, exerciseView, overallView, pickMetric, pointLines, skippedNote, uncountedNote } from './progress-view';

const lib = makeLibrary();
const BENCH = resolveExercise(lib, 'bench press')!, PULLUP = resolveExercise(lib, 'pullups')!, ASSIST = resolveExercise(lib, 'assisted pull-up machine')!, PLANK = resolveExercise(lib, 'plank')!;
const day = (date: string, ...ex: [string, SetEntry[]][]): Day => ({ ...emptyDay(date), weight: { lb: 180, at: null }, training: ex.map(([exercise, sets]) => ({ at: null, exercise, sets })) });
const pts = (id: string, days: Day[]) => sessionPoints(setRows(days, lib).rows, id);

describe('6.13 exerciseView', () => {
  const bench = pts(BENCH, [day('2026-10-03', ['bench press', [[175, 8]]]), day('2026-10-10', ['bench press', [[180, 8]]]), day('2026-10-17', ['bench press', [[185, 8]]])]);
  it('charts the chosen metric by date with the trend in words', () => {
    const v = exerciseView(bench, 'load', 'Bench Press');
    expect(v.empty).toBeNull();
    expect(v.chart!.points).toEqual([{ x: '3 Oct', y: 175 }, { x: '10 Oct', y: 180 }, { x: '17 Oct', y: 185 }]);
    expect(v.chart!.unit).toBe('lb');
    expect(v.trend).toEqual({ direction: 'up', text: '+10 lb since 3 Oct, 3 sessions' });
    expect(v.caption).toMatch(/heaviest set/i);
  });
  it('says so when nothing is logged, and shows numbers without a chart for one session', () => {
    expect(exerciseView([], 'load', 'Bench Press').empty).toBe('No sets logged yet for Bench Press.');
    const one = exerciseView(bench.slice(0, 1), 'load', 'Bench Press');
    expect(one.chart).toBeNull();
    expect(one.empty).toBeNull();
    expect(one.trend.text).toBe('1 session so far: 175 lb');
  });
  it('captions bodyweight reps as totals and assisted load as assistance', () => {
    const pull = pts(PULLUP, [day('2026-10-03', ['pullups', [[0, 8], [0, 6]]]), day('2026-10-10', ['pullups', [[0, 9], [0, 8]]])]);
    expect(exerciseView(pull, 'reps', 'Pull-ups')).toMatchObject({ caption: expect.stringMatching(/total reps/i), chart: { points: [{ x: '3 Oct', y: 14 }, { x: '10 Oct', y: 17 }] } });
    const ass = pts(ASSIST, [day('2026-10-03', ['assisted pull-up machine', [[50, 8]]]), day('2026-10-10', ['assisted pull-up machine', [[40, 8]]])]);
    expect(exerciseView(ass, 'load', 'Assisted').caption).toMatch(/less is stronger/i);
    expect(exerciseView(ass, 'load', 'Assisted').trend.direction).toBe('up');
  });
  it('offers only metrics that have data', () => {
    expect(availableMetrics(bench).map((m) => m.label)).toEqual(['Load', 'Reps', 'e1RM', 'Volume']);
    const pull = pts(PULLUP, [day('2026-10-03', ['pullups', [[0, 8]]])]);
    expect(availableMetrics(pull).map((m) => m.label)).toEqual(['Reps', 'Volume']);   // Load is always 0 and e1RM has none: not offered
    expect(pickMetric(pull, 'load')).toBe('reps');
    expect(pickMetric(bench, 'load')).toBe('load');
  });
  it('offers load for a bodyweight lift once weight is added', () => {
    const weighted = pts(PULLUP, [day('2026-10-03', ['pullups', [[0, 8]]]), day('2026-10-10', ['pullups', [[25, 6]]])]);
    expect(availableMetrics(weighted).map((m) => m.label)).toContain('Load');
  });
  it('shows timed holds in seconds everywhere', () => {
    const plank = pts(PLANK, [day('2026-10-03', ['plank', [[0, 60]]]), day('2026-10-10', ['plank', [[0, 75]]])]);
    expect(availableMetrics(plank).map((m) => m.label)).toEqual(['Time']);   // the top hold; Volume would just repeat it
    const v = exerciseView(plank, 'reps', 'Plank');
    expect(v.chart!.unit).toBe('s');
    expect(v.trend.text).toBe('+15 s since 3 Oct, 2 sessions');
    expect(v.caption).toMatch(/longest hold.*seconds/i);
    expect(v.chart!.label).toBe('Plank, Time by date');
  });
});

describe('6.13 pointLines and skippedNote', () => {
  it('writes each set as one line the way people say it', () => {
    expect(pointLines(pts(BENCH, [day('2026-10-03', ['bench press', [[185, 8], [185, 6]]])])[0]!)).toEqual(['185 × 8', '185 × 6']);
    expect(pointLines(pts(ASSIST, [day('2026-10-03', ['assisted pull-up machine', [[30, 8]]])])[0]!)).toEqual(['30 assist × 8']);
    expect(pointLines(pts(PULLUP, [day('2026-10-03', ['pullups', [[0, 10], [25, 6]]])])[0]!)).toEqual(['10 reps', '+25 × 6']);
    expect(pointLines(pts(PLANK, [day('2026-10-03', ['plank', [[0, 60]]])])[0]!)).toEqual(['60 s']);
  });
  it('words the skipped note once, with the right plural', () => {
    expect(skippedNote(0)).toBeNull();
    expect(skippedNote(1)).toBe('1 logged entry not counted (name not confirmed — Settings › Exercise names)');
    expect(skippedNote(3)).toBe('3 logged entries not counted (name not confirmed — Settings › Exercise names)');
  });
});

describe('6.13 overallView', () => {
  const rows = setRows([day('2026-11-02', ['bench press', [[100, 10]]]), day('2026-11-04', ['bench press', [[100, 10]]]), day('2026-11-09', ['bench press', [[110, 10]]])], lib).rows;
  it('gives the last 26 calendar weeks, empty weeks as zero, with a detail line per week', () => {
    const long = [...setRows([day('2026-03-02', ['bench press', [[100, 10]]])], lib).rows, ...rows];
    const v = overallView(long, '2026-11-11');
    expect(v.volume).toHaveLength(26);
    expect(v.volume.slice(-2)).toEqual([{ x: '2 Nov', y: 2000 }, { x: '9 Nov', y: 1100 }]);
    expect(v.volume[0]).toEqual({ x: '18 May', y: 0 });   // the first logged week was before the window, so the window is the last 26
    expect(v.sessions.slice(-2)).toEqual([{ x: '2 Nov', y: 2 }, { x: '9 Nov', y: 1 }]);
    expect(v.sessions[10]!.y).toBe(0);
    expect(v.detail(24)).toEqual(['Week of 2 Nov', 'Volume 2,000 lb', '2 sessions', '2 sets']);
    expect(v.detail(25)).toEqual(['Week of 9 Nov', 'Volume 1,100 lb', '1 session', '1 set']);
    expect(v.detail(3)).toEqual(['Week of 8 Jun', 'Volume 0 lb', '0 sessions', '0 sets']);
  });
  it('starts at the first logged week for a new user, not months of zeros', () => {
    const v = overallView(rows, '2026-11-25');   // logged from 2 Nov: weeks of 2, 9, 16, 23 Nov
    expect(v.volume.map((p) => p.x)).toEqual(['2 Nov', '9 Nov', '16 Nov', '23 Nov']);
    expect(v.volume.map((p) => p.y)).toEqual([2000, 1100, 0, 0]);
    expect(overallView(rows, '2026-11-04').volume).toHaveLength(1);
  });
  it('is empty with no rows', () => {
    expect(overallView([], '2026-11-11').empty).toBe(true);
    expect(overallView(rows, '2026-11-11').empty).toBe(false);
  });
  it('counts days whose bodyweight work had no body weight, and words it', () => {
    const noWeight = setRows([{ ...day('2026-11-02', ['bench press', [[100, 10]]], ['Pullups', [[0, 10]]]), weight: { lb: null, at: null } }], lib).rows;
    const v = overallView(noWeight, '2026-11-11');
    expect(v.uncounted).toBe(1);
    expect(uncountedNote(1)).toBe('1 session without a body weight not counted');
    expect(uncountedNote(3)).toBe('3 sessions without a body weight not counted');
    expect(uncountedNote(0)).toBeNull();
  });
});
