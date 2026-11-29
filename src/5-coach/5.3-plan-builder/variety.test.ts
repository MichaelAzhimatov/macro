// 5.3 plan-builder — tests: the extra slot choices resolve, stay safe across the matrix, and fill the home and bodyweight gaps
import { describe, expect, it } from 'vitest';
import { makeLibrary, norm, type Joint } from '../../2-training/2.1-exercise-library';
import { planOptions, type PlanOption, type TrainingIntake } from './index';
import { EQUIPMENT_OK, SLOTS, STAND_IN } from './templates';

const lib = makeLibrary();
const run = (o: Partial<TrainingIntake>, joints: Joint[] = []) => {
  const r: TrainingIntake = { goal: 'gain', days: 5, minutes: 75, equipment: 'gym', experience: 'some', ...o };
  return planOptions(r, { experience: r.experience, limits: { joints, redFlags: [] } }, lib);
};
const names = (o: PlanOption) => new Set(o.routines.flatMap((r) => r.exercises.map((e) => lib.byId.get(e.exerciseId)!.name)));
const pats = (o: PlanOption) => new Set([...names(o)].map((n) => lib.byId.get(lib.names.get(norm(n))!)!.pattern));

describe('5.3 slot choices', () => {
  it('every choice resolves to a hand-tagged exercise, and compound slots hold no isolation', () => {
    for (const [id, slot] of Object.entries(SLOTS)) {
      for (const n of slot.choices) {
        const e = lib.byId.get(lib.names.get(norm(n)) ?? '');
        expect(e, `${id}: ${n}`).toBeDefined();
        expect(e!.tagSource, `${id}: ${n}`).toBe('hand');
        if (slot.kind === 'compound') expect(e!.compound, `${id}: ${n}`).toBe(true);
      }
      expect(slot.choices.length, id).toBeGreaterThanOrEqual(3);
    }
  });

  it('still gives no blocks across the matrix', () => {
    let plans = 0;
    for (const experience of ['new', 'some', 'years'] as const) for (const equipment of ['gym', 'home', 'bodyweight'] as const) {
      for (const joints of [[], ['knee'], ['shoulder'], ['wrist'], ['spine-load'], ['ankle', 'elbow']] as Joint[][]) for (const days of [3, 4, 5]) {
        for (const o of run({ experience, equipment, days }, joints).options) {
          expect(o.findings.filter((f) => f.severity === 'block'), `${experience} ${equipment} ${joints} ${o.title}`).toEqual([]);
          plans++;
        }
      }
    }
    expect(plans).toBeGreaterThan(100);
  });
});

describe('5.3 swaps are available with the original\'s equipment', () => {
  it('a bodyweight exercise swaps to bodyweight, a home one to a home-list exercise (or has no swap)', () => {
    const cls = (eq: string) => (EQUIPMENT_OK.bodyweight!.includes(eq) ? 'bodyweight' : EQUIPMENT_OK.home!.includes(eq) ? 'home' : 'gym') as 'bodyweight' | 'home' | 'gym';
    let checked = 0;
    for (const e of lib.all.filter((x) => x.swap && x.tagSource === 'hand' && x.id.startsWith('app:') || ['Chin-Up', 'Bent Over Two-Dumbbell Row', 'Hammer Curls', 'Split Squat with Dumbbells', 'Dumbbell Step Ups', 'Incline Push-Up', 'Hack Squat', 'Smith Machine Squat'].includes(x.name))) {
      if (!e.swap) continue;
      const s = lib.byId.get(lib.names.get(norm(e.swap))!)!;
      const c = cls(e.equipment);
      if (c !== 'gym') expect(EQUIPMENT_OK[c]!, `${e.name} -> ${s.name}`).toContain(s.equipment);
      checked++;
    }
    expect(checked).toBeGreaterThan(5);
  });
});

describe('5.3 inverted rows are honest', () => {
  it('a bodyweight plan says inverted rows stand in for a vertical pull, and carries the exercise note', () => {
    const o = run({ equipment: 'bodyweight', experience: 'some', days: 3 }).options[0]!;
    const why = o.why.join(' ');
    expect(why).toContain(STAND_IN);
    expect(why).toMatch(/Inverted Row: needs a sturdy bar or a low, solid table — never a chair\./);
  });

  it('a gym plan carries no stand-in line', () => {
    expect(run({ equipment: 'gym', days: 3 }).options[0]!.why.join(' ')).not.toContain(STAND_IN);
  });
});

describe('5.3 home and bodyweight gaps are filled', () => {
  it('a bodyweight plan has shoulders, calves and a pull, and no bar or band exercise', () => {
    const o = run({ equipment: 'bodyweight', experience: 'some', days: 4 }).options.find((x) => x.days === 4)!;
    expect(o.weeklySets.shoulders).toBeGreaterThan(0);
    expect(pats(o)).toContain('calf');
    expect(pats(o)).toContain('h-pull');
    expect(o.why.join(' ')).not.toMatch(/No (shoulder press|lateral raise|calf raise)[^.]*with your equipment/);
    for (const n of names(o)) expect(['bodyweight', 'none'], n).toContain(lib.byId.get(lib.names.get(norm(n))!)!.equipment);
    expect(o.why.join(' ')).toMatch(/band or a doorway pull-up bar/);   // arms (curls) and vertical pulls still need one
  });

  it('a new bodyweight lifter gets shoulder work too (prone Y raise)', () => {
    const o = run({ equipment: 'bodyweight', experience: 'new', days: 3 }).options[0]!;
    expect(o.weeklySets.shoulders).toBeGreaterThan(0);
  });

  it('a home plan has shoulders, arms, a vertical pull and calves with no equipment warning for them', () => {
    for (const experience of ['new', 'some'] as const) {
      const o = run({ equipment: 'home', experience, days: 4 }).options.find((x) => x.days === 4)!;
      for (const g of ['shoulders', 'arms'] as const) expect(o.weeklySets[g], `${experience} ${g}`).toBeGreaterThan(0);
      expect(pats(o), experience).toContain('v-pull');
      expect(pats(o), experience).toContain('calf');
      expect(o.why.join(' '), experience).not.toMatch(/with your equipment/);
      expect(o.why.join(' '), experience).not.toMatch(/no exercise fits your equipment/);
    }
  });

  it('a gym plan uses more than one chest, back and leg exercise across the week', () => {
    const o = run({ days: 5, minutes: 90, experience: 'years' }).options[0]!;
    expect(names(o).size).toBeGreaterThanOrEqual(16);
  });
});
