// 2.1 exercise-library — tests: the safety tags (joints, level, rack, swap) and muscle groups
import { describe, expect, it } from 'vitest';
import { BUNDLED, groupsOf, makeLibrary, norm } from './index';

const lib = makeLibrary();
const staples = BUNDLED.filter((e) => e.aliases?.length);
const swapOf = (e: { swap?: string }) => (e.swap ? lib.byId.get(lib.names.get(norm(e.swap)) ?? '') : undefined);

describe('2.1 safety data', () => {
  it('has hand-made tags (joints, level and rack) on every staple, the exercises with aliases', () => {
    expect(staples.length).toBeGreaterThanOrEqual(60);
    for (const e of staples) {
      expect(e.joints, e.name).toBeDefined();
      expect([1, 2, 3], e.name).toContain(e.level);
      expect(typeof e.rack, e.name).toBe('boolean');
    }
  });

  it('tags the main lifts correctly', () => {
    const tag = (name: string) => BUNDLED.find((e) => e.name === name)!;
    expect(tag('Barbell Squat')).toMatchObject({ joints: ['spine-load', 'knee'], rack: true, compound: true });
    expect(tag('Barbell Deadlift').joints).toContain('spine-load');
    expect(tag('Barbell Shoulder Press').joints).toContain('shoulder-overhead');
    expect(tag('Machine Bench Press')).toMatchObject({ joints: [], level: 1, rack: false });
    expect(tag('Leg Press').joints).toEqual(['knee']);
    expect(tag('Triceps Pushdown').compound).toBe(false);
  });

  it('every swap names a hand-tagged exercise that stresses no joint the original does not', () => {
    const swaps = BUNDLED.filter((e) => e.swap);
    expect(swaps.length).toBeGreaterThanOrEqual(25);
    for (const e of swaps) {
      const s = swapOf(e);
      expect(s, `${e.name} -> ${e.swap}`).toBeDefined();
      expect(s!.joints, s!.name).toBeDefined();
      expect(s!.joints!.every((j) => e.joints!.includes(j)), `${e.name} -> ${s!.name}`).toBe(true);
      expect(s!.swap === e.name, 'no swap loops').toBe(false);
    }
  });

  it('leaves what it cannot tell unknown, and tags the rest conservatively', () => {
    const crunch = BUNDLED.find((e) => e.name === 'Cable Crunch')!;
    expect(crunch.joints).toBeUndefined();
    expect(crunch.level).toBe(1);
    const box = BUNDLED.find((e) => e.name === 'Box Squat')!;
    expect(box).toMatchObject({ joints: ['spine-load', 'knee'], rack: true });
    expect(BUNDLED.filter((e) => e.joints === undefined).length).toBeLessThan(BUNDLED.length * 0.5);
  });

  it('derives main muscle groups from the primary muscles', () => {
    const g = (name: string) => groupsOf(BUNDLED.find((e) => e.name === name)!);
    expect(g('Barbell Squat')).toEqual(['legs']);
    expect(g('Barbell Bench Press - Medium Grip')).toEqual(['chest']);
    expect(g('Bent Over Barbell Row')).toEqual(['back']);
    expect(g('Barbell Curl')).toEqual(['arms']);
    expect(g('Ab Roller')).toEqual(['core']);
    expect(BUNDLED.every((e) => groupsOf(e).length > 0)).toBe(true);
  });
});
