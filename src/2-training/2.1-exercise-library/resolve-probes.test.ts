// 2.1 exercise-library — tests: a qualifier that changes the exercise is never an exact match; speed
import { describe, expect, it } from 'vitest';
import { makeLibrary, resolveExercise, resolveWithVariant } from './index';

const lib = makeLibrary();
const r = (n: string) => resolveWithVariant(lib, n);
const nameOf = (n: string) => { const x = r(n); return x && lib.byId.get(x.id)!.name; };

describe('2.1 a qualifier that names the movement', () => {
  it.each([
    ['Bench Press (close grip)', /close.grip.*bench/i],
    ['Curl (incline)', /incline.*curl/i],
    ['Lunge (walking)', /walking lunge/i],
    ['Row (wide grip)', /row/i],
    ['Deadlift (sumo)', /sumo/i],
    ['Squat (front)', /front.*squat/i],
  ])('%s is a suggestion for an exercise that has that movement', (logged, expected) => {
    const x = r(logged)!;
    expect(x.confidence).toBe('suggested');
    expect(lib.byId.get(x.id)!.name).toMatch(expected);
    expect(resolveExercise(lib, logged)).toBeNull();
  });

  it.each(['Squat (single leg)', 'Deadlift (single leg)', 'Lateral Raise, single-arm', 'Cable Curl (one arm)'])(
    '%s is only a suggestion, since the exercise it matches is not one-sided', (logged) => {
      expect(r(logged)!.confidence).toBe('suggested');
      expect(resolveExercise(lib, logged)).toBeNull();
    });

  it('setup notes that do not change the exercise stay exact', () => {
    for (const n of ['Leg Press (selector)', 'Bench Press (flat)', 'Squat (bar only)', 'Treadmill, incline 5', 'Stationary Bike (level 5)']) {
      expect(r(n)!.confidence).toBe('exact');
    }
  });
});

describe('2.1 a Smith qualifier', () => {
  it('suggests the Smith machine version instead of keeping the barbell exercise exact', () => {
    for (const [logged, expected] of [['Bench Press (smith)', 'Smith Machine Bench Press'], ['Squat (smith)', 'Smith Machine Squat'], ['Calf Raise, smith machine', 'Smith Machine Calf Raise']] as const) {
      expect(nameOf(logged)).toBe(expected);
      expect(r(logged)!.confidence).toBe('suggested');
      expect(resolveExercise(lib, logged)).toBeNull();
    }
  });

  it('goes through the same search when the equipment follows " on "', () => {
    expect(nameOf('Squat on smith machine')).toBe('Smith Machine Squat');
    expect(r('Squat on smith machine')!.confidence).toBe('suggested');
    expect(r('Deadlift (smith)')!.confidence).toBe('suggested');
    expect(resolveExercise(lib, 'Deadlift (smith)')).toBeNull();
    expect(nameOf('Calf Raise on Leg Press')).toBe('Standing Calf Raises');   // not equipment: still just a note
  });

  it('keeps the original, as a suggestion, when no Smith version exists', () => {
    expect(r('Lat Pulldown (smith)')!.confidence).toBe('suggested');
    expect(nameOf('Lat Pulldown (smith)')).toBe('Wide-Grip Lat Pulldown');
  });
});

describe('2.1 equipment words match the exercise\'s own equipment', () => {
  it('machine and band pull-ups are the assisted ones, never plain Pullups', () => {
    for (const n of ['Machine Pull-Up', 'Band Pull-Up', 'Machine Pullup (selector)']) {
      expect(nameOf(n)).not.toBe('Pullups');
      expect(nameOf(n)).toMatch(/assisted/i);
    }
    expect(nameOf('Machine Dip')).toBe('Assisted Dip Machine');
  });

  it('a bodyweight exercise does not take an equipment word dropped from the name', () => {
    expect(resolveExercise(lib, 'Dumbbell Pushups')).toBeNull();
    expect(resolveExercise(lib, 'Barbell Pullups')).toBeNull();
    expect(resolveExercise(lib, 'Barbell Romanian Deadlift')).not.toBeNull();   // a barbell exercise: still exact
  });

  it('a trap bar or hex bar is not a barbell', () => {
    expect(nameOf('Trap Bar Deadlift')).toBe('Trap Bar Deadlift');
    expect(nameOf('Hex Bar Deadlift')).toBe('Trap Bar Deadlift');
    expect(resolveExercise(lib, 'Trap Bar Romanian Deadlift')).toBeNull();
    expect(nameOf('Trap Bar Deadlift (heavy)')).toBe('Trap Bar Deadlift');
  });
});

describe('2.1 speed', () => {
  it('resolves 300 new names fast, and each name costs about the same (no growth with the cache)', () => {
    // A fixed 300 ms bound flaked under a busy full-suite run. Instead: the second 150 names must not cost much more than
    // the first 150 (a cache or scan that grows would show here), plus a generous absolute cap (alone this takes ~100 ms).
    const fresh = makeLibrary();
    const lifts = ['curl', 'press', 'row', 'raise', 'squat', 'lunge', 'extension', 'fly', 'pulldown', 'crunch'];
    const kinds = ['wide', 'tempo', 'paused', 'heavy', 'light', 'slow', 'fast', 'mixed', 'pyramid', 'drop'];
    const names = Array.from({ length: 300 }, (_, i) => `${kinds[i % 10]} ${lifts[Math.floor(i / 10) % 10]} variation ${i}`);
    resolveWithVariant(makeLibrary(), 'warm up the jit');
    const time = (xs: string[]) => { const t = performance.now(); for (const n of xs) resolveWithVariant(fresh, n); return performance.now() - t; };
    const first = Math.max(time(names.slice(0, 150)), 1), second = time(names.slice(150));
    console.log(`300 names: ${(first + second).toFixed(0)} ms`);
    expect(second / first).toBeLessThan(3);
    expect(first + second).toBeLessThan(1500);
  });
});
