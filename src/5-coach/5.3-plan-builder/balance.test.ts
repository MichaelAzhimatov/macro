// 5.3 plan-builder — tests: isolation never outweighs the lead lift, per-group "below range" reasons, experience message, home triceps, hip thrust
import { describe, expect, it } from 'vitest';
import { makeLibrary, groupsOf, type Joint } from '../../2-training/2.1-exercise-library';
import { nextDay } from '../5.4-safety-rules';
import { planOptions, type PlanOption, type TrainingIntake } from './index';
import { MESSAGE } from './templates';

const lib = makeLibrary();
const run = (o: Partial<TrainingIntake> = {}, joints: Joint[] = []) => {
  const r: TrainingIntake = { goal: 'gain', days: 3, minutes: 60, equipment: 'gym', experience: 'some', ...o };
  return planOptions(r, { experience: r.experience, limits: { joints, redFlags: [] } }, lib);
};
const week = (o: PlanOption) => {
  const m = new Map<string, number>();
  for (const e of o.routines.flatMap((r) => r.exercises)) m.set(e.exerciseId, (m.get(e.exerciseId) ?? 0) + e.sets);
  return m;
};

describe('5.3 isolation never outweighs the lead lift', () => {
  it('holds for every isolation exercise in every option across the matrix', () => {
    let checked = 0;
    for (const experience of ['new', 'some', 'years'] as const) for (const equipment of ['gym', 'home', 'bodyweight'] as const) {
      for (const joints of [[], ['knee'], ['shoulder'], ['wrist'], ['elbow', 'hip']] as Joint[][]) for (const goal of ['gain', 'strength', 'lose'] as const) {
        for (const o of run({ experience, equipment, goal, days: 5, minutes: 75 }, joints).options) {
          const w = week(o);
          const compounds = [...w].filter(([id]) => lib.byId.get(id)!.compound);
          for (const [id, sets] of w) {
            const e = lib.byId.get(id)!;
            if (e.compound !== false || /Plank|Leg Raise|Crunch/.test(e.name)) continue;   // core is capped on its own
            const same = compounds.filter(([c]) => groupsOf(lib.byId.get(c)!).some((g) => groupsOf(e).includes(g))).map(([, s]) => s);
            const lead = Math.max(...(same.length ? same : compounds.map(([, s]) => s)));
            expect(sets, `${experience} ${equipment} ${joints} ${goal} ${o.title} ${e.name}`).toBeLessThanOrEqual(lead);
            checked++;
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(500);
  });

  it('holds when an isolation exercise has to repeat because few exist (home, bodyweight)', () => {
    for (const o of run({ equipment: 'home', days: 4 }).options) {
      const w = week(o);
      const biggest = Math.max(...[...w].filter(([id]) => lib.byId.get(id)!.compound).map(([, s]) => s));
      for (const [id, sets] of w) if (lib.byId.get(id)!.compound === false && !/Plank/.test(lib.byId.get(id)!.name)) expect(sets).toBeLessThanOrEqual(biggest);
    }
  });
});

describe('5.3 the reason for "below range" is per group', () => {
  it('names a different cause for each group', () => {
    const w = run({ equipment: 'bodyweight', days: 3, minutes: 45 }).options[0]!.why.join(' ');
    expect(w).toMatch(/Below the usual 10–16 weekly sets for /);
    expect(w).toMatch(/arms \(no exercise fits your equipment\)/);
    expect(w).toMatch(/(chest|back) \(to fit 45 minutes\)/);
  });

  it('says "to fit N minutes" for every group when only time is the cause', () => {
    const w = run({ days: 3, minutes: 35 }).options[0]!.why.join(' ');
    expect(w).toMatch(/Below the usual .* \(to fit 35 minutes\)/);
    expect(w).not.toMatch(/equipment/);
  });
});

describe('5.3 no template for the days and experience', () => {
  it('says how many days suit the experience, never the doctor message', () => {
    for (const [days, experience, n] of [[2, 'years', 3], [2, 'new', 2]] as const) {
      const r = run({ days, experience });
      if (experience === 'years') {
        expect(r.options).toEqual([]);
        expect(r.message).toBe('3 or more days a week suit your experience.');
        expect(r.message).not.toMatch(/doctor|physio/);
        expect(MESSAGE.experience(n)).toBe(`${n} or more days a week suit your experience.`);
      } else expect(r.options.length).toBeGreaterThan(0);
    }
  });
});

describe('5.3 home and knee details', () => {
  it('gives home users a dumbbell triceps exercise', () => {
    const names = run({ equipment: 'home', days: 3 }).options.flatMap((o) => o.routines.flatMap((r) => r.exercises)).map((e) => lib.byId.get(e.exerciseId)!.name);
    expect(names.some((n) => /Triceps? Extension/.test(n))).toBe(true);
  });

  it('uses the hip thrust in at most one slot per session under a knee limit', () => {
    for (const o of run({ days: 5 }, ['knee']).options) {
      for (const r of o.routines) expect(r.exercises.filter((e) => lib.byId.get(e.exerciseId)!.name === 'Barbell Hip Thrust').length, `${o.title} ${r.name}`).toBeLessThanOrEqual(1);
    }
  });

  it('knows which day follows which, Sunday to Monday included', () => {
    expect(nextDay('sun')).toBe('mon');
    expect(nextDay('wed')).toBe('thu');
  });
});
