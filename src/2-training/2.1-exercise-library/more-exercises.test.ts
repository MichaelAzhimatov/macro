// 2.1 exercise-library — tests: the gap-filling and variety exercises are fully hand-tagged and their swaps resolve
import { describe, expect, it } from 'vitest';
import { BUNDLED, makeLibrary, norm } from './index';

const lib = makeLibrary();
const get = (name: string) => lib.byId.get(lib.names.get(norm(name)) ?? '')!;
const NEW = [
  'Leverage Chest Press', 'Leverage Incline Chest Press', 'Cable Chest Press', 'Incline Push-Up', 'Dumbbell Incline Row', 'Bent Over Two-Dumbbell Row',
  'Seated One-arm Cable Pulley Rows', 'Chin-Up', 'Machine Shoulder (Military) Press', 'Seated Side Lateral Raise', 'Lateral Raise - With Bands', 'Hammer Curls',
  'Machine Bicep Curl', 'Machine Triceps Extension', 'Hack Squat', 'Smith Machine Squat', 'Split Squat with Dumbbells', 'Dumbbell Step Ups', 'Seated Leg Curl',
  'Seated Calf Raise', 'Calf Press', 'Dumbbell Seated One-Leg Calf Raise', 'Calf Raises - With Bands', 'Dead Bug', 'Reverse Crunch',
  'Pike Push-Up', 'Band Overhead Press', 'Prone Y Raise', 'Band Curl', 'Band Lat Pulldown', 'Bodyweight Calf Raise', 'Single-Leg Calf Raise',
  'Bulgarian Split Squat', 'Bodyweight Step-Up', 'Bodyweight Glute Bridge', 'Side Plank',
];

describe('2.1 more exercises', () => {
  it('has full hand data on every new exercise: joints, level, compound, rack, pattern', () => {
    expect(NEW.length).toBeGreaterThanOrEqual(36);
    for (const n of NEW) {
      const e = get(n);
      expect(e, n).toBeDefined();
      expect(e.tagSource, n).toBe('hand');
      expect(e.joints?.length, `${n} joints (never "none" where there is load)`).toBeGreaterThan(0);
      expect([1, 2, 3], n).toContain(e.level);
      expect(typeof e.compound, n).toBe('boolean');
      expect(typeof e.rack, n).toBe('boolean');
      expect(e.pattern, n).toBeDefined();
    }
  });

  it('resolves every swap to a hand-tagged exercise of the SAME pattern (or has none) that stresses no new joint', () => {
    for (const n of NEW) {
      const e = get(n);
      if (!e.swap) continue;
      const s = get(e.swap);
      expect(s, `${n} -> ${e.swap}`).toBeDefined();
      expect(s.tagSource, e.swap).toBe('hand');
      expect(s.pattern, `${n} -> ${s.name}: same pattern`).toBe(e.pattern);
      expect(s.joints!.every((j) => e.joints!.includes(j)), `${n} -> ${s.name}`).toBe(true);
      expect(s.swap === e.name, 'no swap loops').toBe(false);
    }
  });

  it('every hand-tagged swap in the whole library has the same pattern, except three deliberate stress-avoiding pairs', () => {
    const OK: Record<string, string[]> = { hinge: ['hip-ext'], 'v-push': ['raise'], 'v-pull': ['h-pull', 'raise'] };   // hinge -> hip thrust (no spine load); press -> raise and pulldown -> row (no overhead)
    const hand = BUNDLED.filter((e) => e.tagSource === 'hand' && e.swap);
    expect(hand.length).toBeGreaterThan(30);
    for (const e of hand) expect([e.pattern, ...(OK[e.pattern!] ?? [])], `${e.name} -> ${e.swap}`).toContain(get(e.swap!).pattern);
  });

  it('keeps tags consistent: isolation work is not compound, neck and hip are tagged where they load', () => {
    for (const n of ['Dead Bug', 'Bodyweight Glute Bridge']) expect(get(n).compound, n).toBe(false);
    expect(get('Side Plank').level).toBe(1);
    expect(get('Pike Push-Up').joints).toContain('neck');
    expect(get('Reverse Crunch').joints).toContain('hip');
    expect(get('Inverted Row').note).toMatch(/never a chair/);
  });

  it('tags the stressful ones conservatively', () => {
    expect(get('Pike Push-Up').joints).toEqual(expect.arrayContaining(['shoulder-overhead', 'shoulder', 'wrist', 'elbow']));
    expect(get('Bulgarian Split Squat').joints).toEqual(['knee', 'hip', 'ankle']);
    expect(get('Side Plank').joints).toEqual(['shoulder', 'spine-load']);
    expect(get('Side Plank').kind).toBe('timed');
    expect(get('Dumbbell Step Ups').joints).toContain('spine-load');
  });

  it('counts pull-up bar exercises as `other` equipment, so a bodyweight-only user is not assumed to have a bar', () => {
    for (const n of ['Pullups', 'Chin-Up', 'Hanging Leg Raise']) expect(get(n).equipment, n).toBe('other');
    for (const n of ['Band Curl', 'Band Lat Pulldown', 'Band Overhead Press']) expect(get(n).equipment, n).toBe('bands');
    expect(BUNDLED.length).toBeGreaterThan(660);
  });
});
