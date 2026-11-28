// 3.3 review-data — tests with invented days
import { describe, it, expect } from 'vitest';
import { reviewData } from './index';
import { makeLibrary } from '../../2-training/2.1-exercise-library/index';
import { emptyDay } from '../../0-core/0.1-data-model/index';
import type { Day, Targets } from '../../0-core/0.1-data-model/index';

const targets: Targets = { cal: 2000, protein: 150, carb: 200, fat: 70, sugarMax: 50, fiberMin: 28 };
const meal = (m: Partial<Record<'cal' | 'protein' | 'carb' | 'fat' | 'sugar' | 'fiber' | 'q', number>>) =>
  ({ at: null, name: 'x', cal: 0, protein: 0, carb: 0, fat: 0, sugar: 0, fiber: 0, q: 100, ...m });
const day = (date: string, m: Parameters<typeof meal>[0] | null, over: Partial<Day> = {}): Day =>
  ({ ...emptyDay(date), meals: m ? [meal(m)] : [], ...over });
const perfect = { cal: 2000, protein: 150, carb: 200, fat: 70, sugar: 30, fiber: 30 };
const TODAY = '2030-01-30'; // window 14 -> 2030-01-16..2030-01-29; previous 2030-01-02..2030-01-15

describe('reviewData', () => {
  it('labels itself as data and sets calendar windows ending yesterday', () => {
    const r = reviewData([], targets, TODAY);
    expect(r.label).toBe('DATA — not a conclusion');
    expect(r.window).toEqual({ from: '2030-01-16', to: '2030-01-29' });
    expect(r.current).toMatchObject({ from: '2030-01-16', to: '2030-01-29' });
    expect(r.previous).toMatchObject({ from: '2030-01-02', to: '2030-01-15' });
    expect(r.lifts).toEqual([]);
  });
  it('empty input gives nulls and zeros, not NaN', () => {
    const r = reviewData([], targets, TODAY);
    expect(r.current).toMatchObject({ daysLogged: 0, avg: null, shares: null, itemised: null, sessions: 0 });
    expect(r.flagsSummary).toEqual({});
    expect(r.notes).toEqual([]);
  });
  it('averages complete days only (empty days and today are excluded)', () => {
    const r = reviewData([
      day('2030-01-20', { cal: 2000, protein: 100, carb: 200, fat: 70, q: 50 }),
      day('2030-01-21', { cal: 3000, protein: 150, carb: 300, fat: 100, q: 100 }),
      day('2030-01-22', null, { weight: { lb: 150, at: null } }),
      day(TODAY, { cal: 9000 }),
    ], targets, TODAY);
    expect(r.current.daysLogged).toBe(2);
    expect(r.current.avg).toMatchObject({ cal: 2500, protein: 125, carb: 250, fat: 85 });
    expect(r.current.shares).toEqual({ protein: 22, carb: 44, fat: 34 });
    expect(r.current.itemised).toBe(80); // (2000*50 + 3000*100) / 5000, calorie-weighted
  });
  it('itemised is calorie-weighted across days: a small day counts for little', () => {
    const r = reviewData([day('2030-01-20', { cal: 300, q: 0 }), day('2030-01-21', { cal: 3000, q: 100 })], targets, TODAY);
    expect(r.current.itemised).toBe(91); // 3000*100 / 3300
  });
  it('keeps the previous period separate and counts sessions', () => {
    const s = { name: 'Push', start: null, end: null, minutes: null };
    const r = reviewData([
      day('2030-01-10', { cal: 1800 }),
      day('2030-01-12', null, { session: s }),
      day('2030-01-20', { cal: 2000 }, { session: s }),
      day('2030-01-21', null, { session: s }),
    ], targets, TODAY);
    expect(r.previous).toMatchObject({ daysLogged: 1, sessions: 1 });
    expect(r.previous.avg?.cal).toBe(1800);
    expect(r.current).toMatchObject({ daysLogged: 1, sessions: 2 });
  });
  it('shares come from unrounded averages', () => {
    // averages 4 / 2.333 / 6.667 g; rounding them to 1 decimal first would turn fat 70% into 71%
    const m = (protein: number, carb: number, fat: number) => ({ cal: 100, protein, carb, fat });
    const r = reviewData([day('2030-01-20', m(3, 1, 7)), day('2030-01-21', m(0, 6, 6)), day('2030-01-22', m(9, 0, 7))], targets, TODAY);
    expect(r.current.shares).toEqual({ protein: 19, carb: 11, fat: 70 });
  });
  it('counts skipped input days: invalid dates and overwritten duplicates', () => {
    const r = reviewData([day('2030-01-20', { cal: 1 }), day('2030-01-20', { cal: 2 }), day('nope', { cal: 3 }), day('2030-01-21', { cal: 4 })], targets, TODAY);
    expect(r.skipped).toBe(2);
    expect(reviewData([], targets, TODAY).skipped).toBe(0);
  });
  it('duplicate dates: the later entry wins; bad dates are ignored', () => {
    const r = reviewData([day('2030-01-20', { cal: 1000 }), day('2030-01-20', { cal: 2000 }), day('nope', { cal: 5 })], targets, TODAY);
    expect(r.current.daysLogged).toBe(1);
    expect(r.current.avg?.cal).toBe(2000);
  });
  it('weight trend ends today, and says so', () => {
    const r = reviewData([
      day('2030-01-20', null, { weight: { lb: 150, at: null } }),
      day(TODAY, null, { weight: { lb: 148, at: null } }),
    ], targets, TODAY);
    expect(r.weight.to).toBe(TODAY);
    expect(r.weight.count).toBe(2);
    expect(r.weight.mean).toBe(149);
  });
  it('flagsSummary counts the review days each rule was raised', () => {
    const days = [day('2030-01-20', { ...perfect, protein: 60 })];
    const r = reviewData(days, targets, TODAY);
    expect(r.flagsSummary['protein:low:1']).toBe(1); // only as of the day after
  });
  it('an on-target month raises nothing', () => {
    const days: Day[] = [];
    for (let d = 2; d <= 29; d++) days.push(day(`2030-01-${String(d).padStart(2, '0')}`, perfect));
    expect(reviewData(days, targets, TODAY).flagsSummary).toEqual({});
  });
  it('collects trimmed notes inside the window, oldest first', () => {
    const r = reviewData([
      day('2030-01-25', null, { notes: ' sore knee ' }),
      day('2030-01-18', null, { notes: 'cold' }),
      day('2030-01-17', null, { notes: '   ' }),
      day('2030-01-05', null, { notes: 'too old' }),
      day(TODAY, null, { notes: 'today' }),
    ], targets, TODAY);
    expect(r.notes).toEqual([{ date: '2030-01-18', text: 'cold' }, { date: '2030-01-25', text: 'sore knee' }]);
  });
  it('honours a custom window and rejects bad arguments', () => {
    expect(reviewData([], targets, TODAY, 7).window).toEqual({ from: '2030-01-23', to: '2030-01-29' });
    expect(() => reviewData([], targets, '2030-02-31')).toThrow();
    expect(() => reviewData([], targets, TODAY, 0)).toThrow();
    expect(() => reviewData([], targets, TODAY, 1.5)).toThrow();
  });
});

describe('reviewData lifts', () => {
  const lib = makeLibrary();
  const lifted = (date: string, sets: [number, number][]): Day => ({ ...emptyDay(date), training: [{ at: null, exercise: 'bench press', sets }] });
  const days = [lifted('2030-01-10', [[100, 8]]), lifted('2030-01-20', [[105, 8], [105, 7]]), lifted('2030-01-29', [[105, 8]])];

  it('adds one entry per lift trained in the window when a library is given', () => {
    const r = reviewData(days, targets, TODAY, 14, { lib });
    expect(r.lifts).toHaveLength(1);
    expect(r.lifts[0]).toMatchObject({ topSet: [105, 8], hint: null, reason: null });
    expect(r.lifts[0]!.sessions.map((s) => s.date)).toEqual(['2030-01-20', '2030-01-29']);
    expect(r.lifts[0]!.records.weight).toEqual({ value: 105, date: '2030-01-20' });
  });

  it('passes routine targets through for the hint, and stays empty without a library', () => {
    expect(reviewData(days, targets, TODAY, 14, { lib, targetFor: () => ({ sets: 1, reps: 8 }) }).lifts[0]!.hint).toBe('add load');
    expect(reviewData(days, targets, TODAY).lifts).toEqual([]);
  });
});
