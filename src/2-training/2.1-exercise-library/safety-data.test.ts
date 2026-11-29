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
    expect(tag('Barbell Squat')).toMatchObject({ joints: ['spine-load', 'knee', 'hip', 'ankle'], rack: true, compound: true, pattern: 'squat' });
    expect(tag('Barbell Deadlift').joints).toContain('spine-load');
    expect(tag('Barbell Shoulder Press').joints).toContain('shoulder-overhead');
    expect(tag('Machine Bench Press')).toMatchObject({ joints: ['elbow', 'shoulder'], level: 1, rack: false });
    expect(tag('Leg Press').joints).toEqual(['knee', 'hip']);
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
    expect(box).toMatchObject({ joints: expect.arrayContaining(['spine-load', 'knee', 'hip', 'ankle']), rack: true, tagSource: 'derived' });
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

  it('tags what the checker found missed: knee, shoulder, spine, hip, ankle and neck', () => {
    const joints = (name: string) => BUNDLED.find((e) => e.name === name)!.joints!;
    expect(joints('Lying Leg Curls')).toContain('knee');
    expect(joints('Machine Bench Press')).toEqual(expect.arrayContaining(['elbow', 'shoulder']));
    for (const n of ['Hyperextensions (Back Extensions)', 'Barbell Shrug', 'Barbell Shoulder Press', 'Rowing Machine']) expect(joints(n), n).toContain('spine-load');
    expect(joints('Hanging Leg Raise')).toEqual(expect.arrayContaining(['shoulder-overhead', 'shoulder']));
    for (const n of ['Dips - Chest Version', 'Dumbbell Flyes', 'Butterfly', 'Pushups', 'Barbell Bench Press - Medium Grip', 'Dumbbell Bench Press']) expect(joints(n), n).toContain('shoulder');
    for (const n of ['Assisted Pull-Up Machine', 'Band Assisted Pull-Up']) expect(joints(n), n).toEqual(expect.arrayContaining(['shoulder-overhead', 'shoulder', 'elbow']));
    expect(joints('Rowing Machine')).toEqual(expect.arrayContaining(['knee', 'hip']));
    for (const n of ['Barbell Squat', 'Dumbbell Lunges']) expect(joints(n), n).toEqual(expect.arrayContaining(['hip', 'knee', 'ankle']));
    for (const n of ['Barbell Deadlift', 'Romanian Deadlift', 'Barbell Hip Thrust']) expect(joints(n), n).toContain('hip');
    expect(joints('Standing Calf Raises')).toContain('ankle');
    expect(joints('Barbell Shrug')).toContain('neck');
  });

  it('gives every staple a movement pattern and marks hand tags and derived tags apart', () => {
    for (const e of staples) {
      expect(e.pattern, e.name).toBeDefined();
      expect(e.tagSource, e.name).toBe('hand');
    }
    const derived = BUNDLED.filter((e) => e.tagSource === 'derived');
    expect(derived.length).toBeGreaterThan(300);
    expect(derived.every((e) => e.pattern === undefined && e.joints !== undefined)).toBe(true);
    expect(BUNDLED.filter((e) => e.joints === undefined).every((e) => e.tagSource === undefined)).toBe(true);
  });

  it('derives tags from plurals and spellings, with whole-word patterns', () => {
    const joints = (name: string) => BUNDLED.find((e) => e.name === name)!.joints!;
    expect(joints('Zercher Squats')).toContain('spine-load');
    expect(joints('Cable Deadlifts')).toContain('spine-load');
    for (const e of BUNDLED.filter((x) => /good mornings?|rack pulls?/i.test(x.name) && x.equipment !== 'bands')) expect(e.joints, e.name).toContain('spine-load');
    expect(joints('Smith Machine Overhead Shoulder Press')).toContain('shoulder-overhead');
    // "machine" must not look like "chin": nothing derived is overhead-tagged only because of it
    const bad = BUNDLED.filter((e) => e.tagSource === 'derived' && /machine/i.test(e.name) && e.joints!.includes('shoulder-overhead')
      && !/pull|chin|over.?head|military|shoulder|behind|jerk|snatch|arnold|upright|hand|pulldown/i.test(e.name.replace(/machine/gi, '')));
    expect(bad.map((e) => e.name)).toEqual([]);
  });

  it('keeps spine-load on loaded standing machines, and drops it for seated or supported ones', () => {
    const joints = (name: string) => BUNDLED.find((e) => e.name === name)!.joints!;
    for (const n of ['Smith Machine Squat', 'Hack Squat', 'Smith Machine Stiff-Legged Deadlift', 'Smith Machine Bent Over Row']) expect(joints(n), n).toContain('spine-load');
    for (const n of ['Leg Extensions', 'Seated Leg Curl', 'Machine Shoulder (Military) Press', 'Machine Triceps Extension']) expect(joints(n), n).not.toContain('spine-load');
  });

  it('tags Turkish get-ups, thrusters, standing and dumbbell presses, and bent-over reverse flyes', () => {
    const joints = (name: string) => BUNDLED.find((e) => e.name === name)!.joints!;
    for (const n of ['Kettlebell Turkish Get-Up (Lunge style)', 'Kettlebell Turkish Get-Up (Squat style)']) {
      expect(joints(n), n).toEqual(expect.arrayContaining(['shoulder', 'shoulder-overhead', 'spine-load', 'hip', 'knee']));
    }
    expect(joints('Kettlebell Thruster')).toEqual(expect.arrayContaining(['knee', 'hip', 'spine-load', 'shoulder-overhead', 'shoulder']));
    for (const n of ['Standing Dumbbell Press', 'Seated Dumbbell Press', 'Kettlebell Seated Press', 'Alternating Kettlebell Press', 'Standing Alternating Dumbbell Press']) {
      expect(joints(n), n).toContain('shoulder-overhead');
    }
    for (const n of ['Dumbbell Bench Press', 'Incline Dumbbell Press', 'Dumbbell Floor Press', 'Decline Dumbbell Bench Press', 'One-Arm Kettlebell Floor Press', 'Standing Cable Chest Press']) {
      expect(joints(n), n).not.toContain('shoulder-overhead');
    }
    for (const n of ['Reverse Flyes', 'Reverse Flyes With External Rotation']) expect(joints(n), n).toEqual(expect.arrayContaining(['spine-load', 'hip']));
    expect(joints('Reverse Machine Flyes')).not.toContain('spine-load');
  });

  it('has hand-tagged home and bodyweight staples with a pattern for each basic movement', () => {
    const hand = (name: string) => BUNDLED.find((e) => e.name === name)!;
    const home: Record<string, string> = {
      'Bodyweight Squat': 'squat', 'Bodyweight Walking Lunge': 'lunge', 'Inverted Row': 'h-pull', 'Bench Dips': 'h-push',
      'Single Leg Glute Bridge': 'hip-ext', Plank: 'core', 'Band Pull Apart': 'h-pull', 'Stiff-Legged Dumbbell Deadlift': 'hinge',
      'Calf Raise On A Dumbbell': 'calf', Crunches: 'core', 'Seated Dumbbell Press': 'v-push',
    };
    for (const [name, pattern] of Object.entries(home)) {
      expect(hand(name), name).toMatchObject({ tagSource: 'hand', pattern });
      expect(hand(name).joints, name).toBeDefined();
    }
    expect(hand('Bodyweight Squat').level).toBe(1);
    expect(hand('Bench Dips').level).toBe(2);
    expect(hand('Bench Dips').swap).toBeUndefined();
    expect(hand('Dumbbell Lunges').joints).toContain('spine-load');
    expect(BUNDLED.filter((e) => e.tagSource === 'hand').length).toBeGreaterThanOrEqual(75);
  });
});
