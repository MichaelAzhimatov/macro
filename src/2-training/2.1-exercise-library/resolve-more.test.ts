// 2.1 exercise-library — tests: plurals, setup words, partial names, lists
import { describe, expect, it } from 'vitest';
import { makeLibrary, norm, resolveWithVariant, searchExercises } from './index';

const lib = makeLibrary();

describe('2.1 plurals, setup words and partial names', () => {
  const nameOf = (n: string) => { const r = resolveWithVariant(lib, n); return r && lib.byId.get(r.id)!.name; };

  it('treats -es and -ies plurals like -s', () => {
    expect(norm('crunches')).toBe(norm('crunch'));
    expect(norm('lunges')).toBe(norm('lunge'));
    expect(norm('presses')).toBe(norm('press'));
    expect(norm('flies')).toBe(norm('flyes'));
    expect(norm('raises')).toBe(norm('raise'));
    expect(nameOf('Cable Crunches')).toBe('Cable Crunch');
    expect(nameOf('Dumbbell Flies')).toBe('Dumbbell Flyes');
  });

  it.each([
    ['Single-Arm Dumbbell Row', 'One-Arm Dumbbell Row', ''],
    ['One Arm DB Row (selector)', 'One-Arm Dumbbell Row', 'selector'],
    ['Dual-Pulley Chest Press', 'Cable Chest Press', ''],
    ['Pectoral Fly Machine', 'Butterfly', ''],
    ['Seated Dumbbell Overhead Press', 'Dumbbell Shoulder Press', ''],
    ['Adduction Machine (selector)', 'Thigh Adductor', 'selector'],
    ['Abduction Machine', 'Thigh Abductor', ''],
    ['Calf Raise on Leg Press', 'Standing Calf Raises', 'on Leg Press'],
    ['Reverse Lunge (dumbbells)', 'Dumbbell Rear Lunge', ''],
    ['Reverse Landmine Lunge', 'Landmine Lunge', ''],
    ['Barbell Bench Press', 'Barbell Bench Press - Medium Grip', ''],
  ])('%s', (logged, expected, variant) => {
    expect(nameOf(logged)).toBe(expected);
    expect(resolveWithVariant(lib, logged)!.variant).toBe(variant);
  });

  it('matches when every word of the logged name is in a library name, and the shortest wins', () => {
    expect(nameOf('Incline Press Dumbbell')).toBe('Incline Dumbbell Press');
    expect(nameOf('Walking Lunges, dumbbells')).toBe('Bodyweight Walking Lunge');   // not the barbell one: the log said dumbbells
  });

  it('allows one missing word when three or more distinguish the exercise (equipment words are optional)', () => {
    expect(nameOf('Dumbbell Hammer Preacher Curl')).toBe('Preacher Hammer Dumbbell Curl');
  });

  it('drops one unknown word only when three or more remain, and only for a close match', () => {
    const r = resolveWithVariant(lib, 'Incline Zottman Press');
    expect(r && lib.byId.get(r.id)!.name).toMatch(/incline/i);
    expect(resolveWithVariant(lib, 'Zottman Press')).toBeNull();
  });

  it('does not guess from a single word, or from words that match nothing', () => {
    expect(resolveWithVariant(lib, 'Press')).toBeNull();
    expect(resolveWithVariant(lib, 'Zottman Wrist Special')).toBeNull();
    expect(resolveWithVariant(lib, 'Bench Zottman')).toBeNull();
  });

  it('leaves a list of several exercises unresolved', () => {
    for (const n of ['Core: plank, side plank, dead bug', 'Rehab (3 of 4 exercises)', 'Plank, side plank, dead bug', 'Warm-up exercises']) {
      expect(resolveWithVariant(lib, n)).toBeNull();
    }
  });
});

describe('2.1 search puts the common lift first', () => {
  const order = (q: string) => searchExercises(lib, q, 30).map((e) => e.name);
  const before = (list: string[], a: string, b: string) => {
    expect(list).toContain(a);
    expect(list.indexOf(a)).toBeLessThan(list.includes(b) ? list.indexOf(b) : Infinity);
  };

  it('squat: Barbell Squat first, then staples before generic variants', () => {
    const o = order('squat');
    expect(o[0]).toBe('Barbell Squat');
    before(o, 'Front Barbell Squat', 'Box Squat');
    before(o, 'Barbell Squat', 'Box Squat');
    expect(order('Squat ')).toEqual(o);
  });

  it('bench: Barbell Bench Press first, Dumbbell Bench Press before Bench Dips', () => {
    const o = order('bench');
    expect(o[0]).toBe('Barbell Bench Press - Medium Grip');
    before(o, 'Dumbbell Bench Press', 'Bench Dips');
  });

  it('row: Bent Over Barbell Row first, One-Arm Dumbbell Row before Sled Row', () => {
    const o = order('row');
    expect(o[0]).toBe('Bent Over Barbell Row');
    before(o, 'One-Arm Dumbbell Row', 'Sled Row');
  });

  it('curl: Barbell Curl first, Dumbbell Bicep Curl before Drag Curl', () => {
    const o = order('curl');
    expect(o[0]).toBe('Barbell Curl');
    before(o, 'Dumbbell Bicep Curl', 'Drag Curl');
  });

  it('a staple needs the query as a whole word of its name: "leg" is Leg Press, "push" is Push Press', () => {
    const leg = order('leg');
    expect(leg).toContain('Leg Press');
    expect(leg.indexOf('Leg Press')).toBeLessThan(leg.indexOf('Stiff-Legged Barbell Deadlift') === -1 ? Infinity : leg.indexOf('Stiff-Legged Barbell Deadlift'));
    const push = order('push');
    expect(push.indexOf('Push Press')).toBeGreaterThanOrEqual(0);
    expect(push.indexOf('Push Press')).toBeLessThan(push.indexOf('Triceps Pushdown') === -1 ? Infinity : push.indexOf('Triceps Pushdown'));
  });

  it('an exact name or alias still beats a staple', () => {
    expect(order('box squat')[0]).toBe('Box Squat');
    expect(order('front squat')[0]).toBe('Front Barbell Squat');
  });
});
