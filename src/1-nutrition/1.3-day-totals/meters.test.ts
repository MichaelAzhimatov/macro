// 1.3 day-totals — tests: the meters, the calorie split and the pace line
import { describe, expect, it } from 'vitest';
import { ZERO, type Macros, type Targets } from '../../0-core/0.1-data-model/index';
import { calorieSplit, macroMeters, paceLine } from './index';

const T: Targets = { cal: 2000, protein: 100, carb: 200, fat: 70, sugarMax: 40, fiberMin: 30 };
const eaten = (o: Partial<Macros>): Macros => ({ ...ZERO, ...o });
const state = (t: Macros, label: string) => macroMeters(t, T).find((m) => m.label === label)!.state;

describe('1.3 macroMeters', () => {
  it('shows six rows with text, ratio and thousands separators (g for macros)', () => {
    const rows = macroMeters(eaten({ cal: 1240, protein: 112, carb: 150, fat: 40, sugar: 20, fiber: 18.4 }), T);
    expect(rows.map((r) => r.label)).toEqual(['Calories', 'Protein', 'Carbs', 'Fat', 'Sugar', 'Fiber']);
    expect(rows[0]).toMatchObject({ text: '1,240 / 2,000', ratio: 0.62 });
    expect(rows[1]).toMatchObject({ text: '112 / 100 g', ratio: 1.12 });
    expect(rows[5]!.text).toBe('18 / 30 g');
  });

  it('nothing logged: every meter is good with an empty bar', () => {
    for (const m of macroMeters(ZERO, T)) expect(m).toMatchObject({ state: 'good', ratio: 0 });
  });

  it('while the day is in progress (calories under 92%) nothing is low, only high shows', () => {
    const t = eaten({ cal: 1000, protein: 10, carb: 10, fat: 100, sugar: 50, fiber: 1 });
    expect(['Calories', 'Protein', 'Carbs', 'Fiber'].map((l) => state(t, l))).toEqual(['good', 'good', 'good', 'good']);
    expect(['Fat', 'Sugar'].map((l) => state(t, l))).toEqual(['high', 'high']);
  });

  it('once calories reach 92%, 80-120% is good for calories, protein, carbs and fat', () => {
    const at = (o: Partial<Macros>) => eaten({ cal: 1840, protein: 100, carb: 200, fat: 70, ...o });
    expect(state(at({}), 'Calories')).toBe('good');                       // exactly 92%
    expect(state(at({ protein: 79 }), 'Protein')).toBe('low');
    expect(state(at({ protein: 80 }), 'Protein')).toBe('good');
    expect(state(at({ carb: 240 }), 'Carbs')).toBe('good');                // exactly 120%
    expect(state(at({ carb: 241 }), 'Carbs')).toBe('high');
    expect(state(at({ fat: 50 }), 'Fat')).toBe('low');
    expect(state(eaten({ cal: 2500 }), 'Calories')).toBe('high');
  });

  it('sugar is a ceiling and fiber a floor', () => {
    const done = { cal: 2000 };
    expect(state(eaten({ ...done, sugar: 40 }), 'Sugar')).toBe('good');
    expect(state(eaten({ ...done, sugar: 41 }), 'Sugar')).toBe('high');
    expect(state(eaten({ ...done, sugar: 0 }), 'Sugar')).toBe('good');     // never "low"
    expect(state(eaten({ ...done, fiber: 23 }), 'Fiber')).toBe('low');
    expect(state(eaten({ ...done, fiber: 24 }), 'Fiber')).toBe('good');
    expect(state(eaten({ ...done, fiber: 90 }), 'Fiber')).toBe('good');    // never "high"
  });
});

describe('1.3 targets of zero or less', () => {
  it('a meter with no target says so: ratio 0, good, no division by zero', () => {
    const rows = macroMeters(eaten({ cal: 1500, protein: 120, fat: 50 }), { ...T, protein: 0, fiberMin: -5 });
    expect(rows[1]).toEqual({ label: 'Protein', text: '120 g · no target', ratio: 0, state: 'good' });
    expect(rows[5]).toMatchObject({ text: '0 g · no target', ratio: 0, state: 'good' });
    expect(rows[3]!.text).toBe('50 / 70 g');
  });
  it('with no calorie target there is no pace line and nothing is low', () => {
    const none = { ...T, cal: 0 };
    expect(macroMeters(eaten({ cal: 1500, protein: 1, carb: 1 }), none).map((m) => m.state)).toEqual(Array(6).fill('good'));
    expect(macroMeters(eaten({ cal: 1500 }), none)[0]).toMatchObject({ text: '1,500 · no target', ratio: 0 });
    expect(paceLine(eaten({ cal: 700, fat: 60 }), none)).toBeNull();
    expect(paceLine(eaten({ cal: 700, fat: 60 }), { ...none, cal: -1 })).toBeNull();
  });
  it('the pace line skips a nutrient with no target', () => {
    expect(paceLine(eaten({ cal: 700, fat: 60, protein: 35, fiber: 10, sugar: 14 }), { ...T, fat: 0 })).toBeNull();
    expect(paceLine(eaten({ cal: 700, fat: 20, protein: 5, fiber: 10, sugar: 14 }), { ...T, protein: 0 })).toBeNull();
  });
});

describe('1.3 calorieSplit', () => {
  it('shares of calories from protein x4, carbs x4, fat x9, summing to 100', () => {
    expect(calorieSplit(eaten({ protein: 50, carb: 100, fat: 20 }))).toEqual({ protein: 26, carb: 51, fat: 23 });
    const s = calorieSplit(eaten({ protein: 1, carb: 1, fat: 1 }))!;
    expect(s.protein + s.carb + s.fat).toBe(100);
  });
  it('always sums to exactly 100, whatever the rounding', () => {
    for (const [p, c, f] of [[33, 33, 33], [7, 91, 13], [1, 2, 3], [100, 1, 1]] as const) {
      const s = calorieSplit(eaten({ protein: p, carb: c, fat: f }))!;
      expect(s.protein + s.carb + s.fat).toBe(100);
    }
  });
  it('is null when nothing is logged', () => {
    expect(calorieSplit(ZERO)).toBeNull();
    expect(calorieSplit(eaten({ cal: 500, sugar: 5 }))).toBeNull();
  });
});

describe('1.3 paceLine', () => {
  /** A day exactly on pace for `cal`, then changed by `o`. */
  const day = (cal: number, o: Partial<Macros> = {}): Macros => {
    const f = cal / T.cal;
    return eaten({ cal, protein: T.protein * f, carb: T.carb * f, fat: T.fat * f, sugar: T.sugarMax * f, fiber: T.fiberMin * f, ...o });
  };
  it('names a ceiling running hot, relative to how far through the day\'s calories you are', () => {
    expect(paceLine(day(700, { fat: 49 }), T)).toBe('Fat running hot — 70 % of target at 35 % of calories');
  });
  it('names a floor running behind', () => {
    expect(paceLine(day(700, { protein: 10 }), T)).toBe('Protein running behind — 10 % of target at 35 % of calories');
  });
  it('picks the worst gap, only if it is at least 10 points', () => {
    expect(paceLine(day(1000, { protein: 30, fat: 40 }), T)).toBe('Protein running behind — 30 % of target at 50 % of calories');
    expect(paceLine(day(1000, { protein: 41, fat: 41 }), T)).toBeNull();      // 9 and 8.6 points
    expect(paceLine(day(1000, { protein: 40 }), T)).toBe('Protein running behind — 40 % of target at 50 % of calories');   // exactly 10
  });
  it('is quiet when on pace, for carbs, for a finished day, and for an empty one', () => {
    expect(paceLine(day(700), T)).toBeNull();
    expect(paceLine(day(700, { carb: 190 }), T)).toBeNull();
    expect(paceLine(day(1840, { fat: 80 }), T)).toBeNull();
    expect(paceLine(ZERO, T)).toBeNull();
  });
});
