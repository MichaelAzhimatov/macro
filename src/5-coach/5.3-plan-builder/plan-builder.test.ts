// 5.3 plan-builder — tests: options for invented profiles, and the matrix of everything that could go wrong
import { describe, expect, it } from 'vitest';
import { groupsOf, makeLibrary, norm, type Joint } from '../../2-training/2.1-exercise-library';
import { WEEKLY, checkPlan, type Profile } from '../5.4-safety-rules';
import { planOptions, type Equipment, type Experience, type Goal, type TrainingIntake } from './index';
import { SLOTS } from './templates';

const lib = makeLibrary();
const profile = (joints: Joint[] = [], o: Partial<Profile> = {}): Profile => ({ experience: 'some', limits: { joints, redFlags: [] }, ...o });
const ask = (o: Partial<TrainingIntake> = {}): TrainingIntake => ({ goal: 'gain', days: 4, minutes: 60, equipment: 'gym', experience: 'some', ...o });
const plan = (r: Partial<TrainingIntake> = {}, p: Partial<Profile> & { joints?: Joint[] } = {}) => {
  const req = ask(r);
  return planOptions(req, { ...profile(p.joints), experience: req.experience, ...p }, lib);
};

describe('5.3 options', () => {
  it('offers the longest templates that fit the days available, up to three', () => {
    expect(plan({ days: 5 }).options.map((o) => o.days)).toEqual([5, 4, 3]);
    expect(plan({ days: 4 }).options.map((o) => o.days)).toEqual([4, 3, 2]);
    expect(plan({ days: 3 }).options.map((o) => o.days)).toEqual([3, 2]);
    expect(plan({ days: 2 }).options.map((o) => o.days)).toEqual([2]);
    expect(plan({ days: 5, experience: 'new' }).options.map((o) => o.days)).toEqual([4, 3, 2]);   // five days is for lifters with experience
  });

  it('gives each option a schedule, routines, weekly sets, rest days, minutes, a deload note and why lines', () => {
    const o = plan({ days: 3 }).options[0]!;
    expect(o.title).toBe('3-day full body A/B/C');
    expect(o.schedule).toEqual({ mon: ['three-day-1'], wed: ['three-day-2'], fri: ['three-day-3'] });
    expect(o.routines.map((r) => r.name)).toEqual(['Full body A', 'Full body B', 'Full body C']);
    expect(o.restDays).toBe(4);
    expect(o.minutes).toBeGreaterThan(20);
    expect(o.deload).toMatch(/Every 5th week/);
    expect(o.why.length).toBeGreaterThanOrEqual(3);
    expect(Object.keys(o.weeklySets).sort()).toEqual(['arms', 'back', 'chest', 'core', 'legs', 'shoulders']);
  });

  it('keeps weekly sets for the main groups inside the range for the experience level', () => {
    for (const experience of ['new', 'some', 'years'] as const) {
      const [min, max] = WEEKLY[experience];
      for (const o of plan({ experience, days: 4, minutes: 90 }).options.filter((x) => x.days >= 3 && !(experience === 'years' && x.days === 4))) {   // two days cannot reach the range at 5 sets an exercise; four days leave years short on chest
        for (const g of ['chest', 'back', 'legs', 'shoulders', 'arms'] as const) {
          expect(o.weeklySets[g]!, `${experience} ${o.title} ${g}`).toBeGreaterThanOrEqual(min);
          expect(o.weeklySets[g]!, `${experience} ${o.title} ${g}`).toBeLessThanOrEqual(max);
        }
        expect(o.findings.filter((f) => f.rule === 'weekly-sets')).toEqual([]);
      }
    }
  });

  it('says so when a four-day plan for years of experience falls short on chest, because it is true', () => {
    const o = plan({ experience: 'years', days: 4, minutes: 90 }).options.find((x) => x.days === 4)!;
    expect(o.weeklySets.chest).toBe(10);
    expect(o.why.join(' ')).toMatch(/Below the usual 12–20 weekly sets for chest/);
  });

  it('sets reps and rest by goal and experience', () => {
    const reps = (r: Partial<TrainingIntake>) => plan({ days: 3, ...r }).options[0]!.routines[0]!.exercises.map((e) => e.reps);
    expect(reps({ goal: 'strength' })[0]).toBe('3-5');
    expect(reps({ goal: 'gain' })[0]).toBe('6-10');
    expect(reps({ goal: 'lose' })[0]).toBe('8-12');
    expect(reps({ goal: 'strength', experience: 'new' })[0]).toBe('8-12');
    expect(plan({ days: 3, goal: 'strength' }).options[0]!.routines[0]!.exercises[0]!.restSec).toBe(180);
  });

  it('gives new lifters only simple exercises', () => {
    for (const o of plan({ experience: 'new', days: 4 }).options) {
      for (const e of o.routines.flatMap((r) => r.exercises)) expect(lib.byId.get(e.exerciseId)!.level, e.exerciseId).toBe(1);
    }
  });

  it('only uses exercises with hand tags', () => {
    for (const o of plan({ days: 5 }).options) for (const e of o.routines.flatMap((r) => r.exercises)) expect(lib.byId.get(e.exerciseId)!.tagSource).toBe('hand');
  });
});

describe('5.3 facts in plain words', () => {
  it('says the minimum days, the sweet spot and the rest days with the reason', () => {
    const o = plan({ days: 3, goal: 'lose', experience: 'new' }).options[0]!;
    expect(o.facts.frequency).toBe('At least 2 days a week to make progress at losing fat while keeping muscle; 3 is the sweet spot for you.');
    expect(o.facts.rest).toMatch(/^Rest days: Tue, Thu, Sat, Sun\./);
    expect(o.facts.rest).toMatch(/at least two rest days/);
  });

  it('says so when a plan has fewer days than the minimum', () => {
    expect(plan({ days: 2, goal: 'gain' }).options[0]!.facts.frequency).toMatch(/This plan is below that\.$/);
  });

  it('adds the steps and cardio line for fat loss and fitness only', () => {
    expect(plan({ goal: 'lose' }).options[0]!.facts.cardio).toMatch(/steps/);
    expect(plan({ goal: 'fitness' }).options[0]!.facts.cardio).toMatch(/cardio/);
    for (const goal of ['gain', 'maintain', 'strength'] as const) expect(plan({ goal }).options[0]!.facts.cardio).toBeUndefined();
  });
});

describe('5.3 limits, time and safety', () => {
  it('swaps what a limited joint cannot do, and says why', () => {
    const o = plan({ days: 3 }, { joints: ['wrist'] }).options[0]!;
    const names = o.routines.flatMap((r) => r.exercises).map((e) => lib.byId.get(e.exerciseId)!);
    expect(names.every((e) => !e.joints!.includes('wrist'))).toBe(true);
    expect(o.why.join(' ')).toMatch(/Dumbbell Bench Press instead of Barbell Bench Press - Medium Grip, to protect your wrist/);
  });

  it('says nothing about a swap that was only for variety, or when no limit applies', () => {
    expect(plan({ days: 3 }).options[0]!.why.join(' ')).not.toMatch(/instead of/);
    expect(plan({ days: 3, equipment: 'home' }).options[0]!.why.join(' ')).not.toMatch(/instead of/);
  });

  it('keeps knee-limited plans free of knee exercises, and leaves the leg slots out with a reason', () => {
    const o = plan({ days: 3 }, { joints: ['knee'] }).options[0]!;
    const names = o.routines.flatMap((r) => r.exercises).map((e) => lib.byId.get(e.exerciseId)!);
    expect(names.every((e) => !e.joints!.includes('knee'))).toBe(true);
    expect(o.why.join(' ')).toContain('Full body A: Barbell Hip Thrust instead of Barbell Squat, to protect your knee.');
  });

  it('leaves a slot out when nothing safe exists, and says so', () => {
    const o = plan({ days: 3, equipment: 'bodyweight' }).options[0]!;
    expect(o.why.join(' ')).toMatch(/No .* with your equipment \(bodyweight\)/);
  });

  it('trims isolation work to fit the minutes asked for', () => {
    const long = plan({ days: 3, minutes: 90 }).options[0]!, short = plan({ days: 3, minutes: 35 }).options[0]!;
    expect(short.minutes).toBeLessThan(long.minutes);
    expect(short.minutes).toBeLessThanOrEqual(40);
    expect(short.why.join(' ')).toMatch(/isolation work is left out/);
    expect(short.routines[0]!.exercises.length).toBeLessThan(long.routines[0]!.exercises.length);
  });

  it('gives no options for a red flag, only the doctor message', () => {
    const r = plan({}, { limits: { joints: [], redFlags: ['chest pain'] } });
    expect(r.options).toEqual([]);
    expect(r.message).toMatch(/speak with a doctor first/i);
  });

  it('says so when every limit leaves nothing safe', () => {
    const all: Joint[] = ['spine-load', 'shoulder-overhead', 'shoulder', 'knee', 'hip', 'ankle', 'elbow', 'wrist', 'neck'];
    const r = plan({ days: 3 }, { joints: all });
    expect(r.options.every((o) => o.findings.every((f) => f.severity === 'warn'))).toBe(true);
    if (!r.options.length) expect(r.message).toMatch(/Speak with a doctor or physio/);
  });
});

describe('5.3 every option passes the rules, whatever the profile', () => {
  const limits: Joint[][] = [[], ['knee'], ['shoulder'], ['shoulder-overhead'], ['spine-load'], ['hip'], ['elbow'], ['ankle', 'wrist'], ['shoulder', 'knee'], ['neck', 'hip', 'spine-load']];
  const goals: Goal[] = ['lose', 'maintain', 'gain', 'strength', 'fitness'];
  const kits: Equipment[] = ['gym', 'home', 'bodyweight'];
  const levels: Experience[] = ['new', 'some', 'years'];

  it('has zero blocks in every option across experience x days x equipment x limits x goal', () => {
    let options = 0;
    for (const experience of levels) for (const days of [2, 3, 4, 5, 6]) for (const equipment of kits) for (const joints of limits) for (const goal of goals) {
      const r = planOptions({ goal, days, minutes: 50, equipment, experience }, profile(joints, { experience }), lib);
      for (const o of r.options) {
        options++;
        const blocks = checkPlan(o.routines, o.schedule, profile(joints, { experience }), lib).filter((f) => f.severity === 'block');
        expect(blocks, `${experience} ${days}d ${equipment} ${joints} ${goal} ${o.title}`).toEqual([]);
        expect(o.days).toBeLessThanOrEqual(days);
        expect(Object.values(o.schedule).flat().every((id) => o.routines.some((x) => x.id === id))).toBe(true);
        if (experience === 'new') expect(o.days).toBeLessThan(5);
      }
    }
    expect(options).toBeGreaterThan(1000);
  });

  it('names only exercises the library knows, from the slot tables', () => {
    const wanted = new Set(Object.values(SLOTS).flatMap((s) => s.choices));
    for (const name of wanted) expect(lib.names.has(norm(name)), name).toBe(true);
  });

  it('puts every muscle group of a full gym plan in', () => {
    for (const o of plan({ days: 3 }).options) {
      const groups = new Set(o.routines.flatMap((r) => r.exercises).flatMap((e) => groupsOf(lib.byId.get(e.exerciseId)!)));
      for (const g of ['chest', 'back', 'legs', 'shoulders'] as const) expect(groups.has(g), `${o.title} ${g}`).toBe(true);
    }
  });
});
