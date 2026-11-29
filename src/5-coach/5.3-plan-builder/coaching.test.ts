// 5.3 plan-builder — tests for it as a coaching tool: complete sessions, set shares, tiers, true why lines, time, equipment
import { describe, expect, it } from 'vitest';
import { BUNDLED, makeLibrary, resolveExercise, type Joint } from '../../2-training/2.1-exercise-library';
import type { Profile } from '../5.4-safety-rules';
import { planOptions, type PlanOption, type TrainingIntake } from './index';
import { MESSAGE } from './templates';

const lib = makeLibrary();
const ask = (o: Partial<TrainingIntake> = {}): TrainingIntake => ({ goal: 'gain', days: 3, minutes: 60, equipment: 'gym', experience: 'some', ...o });
const prof = (joints: Joint[], experience: TrainingIntake['experience']): Profile => ({ experience, limits: { joints, redFlags: [] } });
const run = (o: Partial<TrainingIntake> = {}, joints: Joint[] = [], l = lib) => planOptions(ask(o), prof(joints, ask(o).experience), l);
const info = (id: string) => lib.byId.get(id)!;
const exercises = (o: PlanOption) => o.routines.flatMap((r) => r.exercises.map((e) => ({ ...e, info: info(e.exerciseId), routine: r.name })));
/** Weekly sets of the busiest single exercise whose name matches. */
const weekly = (o: PlanOption, match: RegExp) => Math.max(0, ...[...new Set(exercises(o).map((e) => e.info.name))].filter((n) => match.test(n) && !/Leg Curl/.test(n)).map((n) => exercises(o).filter((e) => e.info.name === n).reduce((s, e) => s + e.sets, 0)));

describe('5.3 every session is complete', () => {
  const classes = { push: ['h-push', 'v-push'], pull: ['h-pull', 'v-pull'], lower: ['squat', 'lunge', 'hinge', 'hip-ext'] };
  const has = (o: PlanOption, r: PlanOption['routines'][number], k: keyof typeof classes) => r.exercises.some((e) => classes[k].includes(info(e.exerciseId).pattern!));

  it('has at least 3 exercises and a compound for what the session is for', () => {
    for (const experience of ['new', 'some', 'years'] as const) for (const equipment of ['gym', 'home', 'bodyweight'] as const) for (const joints of [[], ['knee'], ['wrist']] as Joint[][]) {
      for (const o of run({ experience, equipment, days: 5, minutes: 60 }, joints).options) {
        for (const r of o.routines) {
          expect(r.exercises.length, `${experience} ${equipment} ${joints} ${o.title} ${r.name}`).toBeGreaterThanOrEqual(3);
          const need = /^Upper/.test(r.name) ? ['push', 'pull'] : /^Lower|^Legs/.test(r.name) ? ['lower'] : /^Push/.test(r.name) ? ['push'] : /^Pull/.test(r.name) ? ['pull'] : ['lower', 'push', 'pull'];
          for (const k of need as (keyof typeof classes)[]) expect(has(o, r, k), `${o.title} ${r.name} needs ${k}`).toBe(true);
        }
      }
    }
  });

  it('drops a template that cannot be completed, and says the real cause', () => {
    const r = run({ days: 3 }, ['elbow']);
    expect(r.options).toEqual([]);
    expect(r.message).toBe(MESSAGE.limits);
    expect(r.dropped.length).toBeGreaterThan(0);
  });

  it('says to add a band or a doorway bar when only equipment is missing', () => {
    const names = new Set(['Inverted Row', 'Pullups', 'Band Assisted Pull-Up']);
    const poor = makeLibrary([], {}, BUNDLED.filter((e) => !names.has(e.name)));
    const r = planOptions(ask({ equipment: 'bodyweight' }), prof([], 'some'), poor);
    expect(r.options).toEqual([]);
    expect(r.message).toBe(MESSAGE.equipment);
    expect(r.message).toMatch(/band or a doorway pull-up bar/);
  });

  it('says to pick at least 2 days when 1 is asked for', () => {
    for (const days of [1, 0]) expect(run({ days })).toMatchObject({ options: [], message: MESSAGE.days });
    expect(MESSAGE.days).toMatch(/at least 2 days/);
  });
});

describe('5.3 sets are shared by role', () => {
  const years = () => run({ goal: 'strength', experience: 'years', days: 5, minutes: 90 }).options.find((o) => o.days === 5)!;

  it('gives squat and Romanian deadlift more weekly sets than curls (strength, years, 5 days)', () => {
    const o = years();
    expect(weekly(o, /^Barbell Squat$/)).toBeGreaterThan(weekly(o, /Curl/));
    expect(weekly(o, /^Romanian Deadlift$/)).toBeGreaterThan(weekly(o, /Curl/));
  });

  it('gives each group\'s lead compound at least 40 % of the group (up to 5 a session) and 3 or more where it appears', () => {
    for (const experience of ['some', 'years'] as const) {
      for (const o of run({ experience, days: 5, minutes: 90 }).options.filter((x) => x.days >= 3)) {
        for (const g of ['chest', 'back', 'legs', 'shoulders'] as const) {
          const list = exercises(o).filter((e) => e.info.primary.some((m) => ({ chest: ['chest'], back: ['lats', 'middle back', 'lower back', 'traps'], legs: ['quadriceps', 'hamstrings', 'glutes', 'calves'], shoulders: ['shoulders'] })[g].includes(m)));
          const total = list.reduce((n, e) => n + e.sets, 0);
          const lead = list.find((e) => e.info.compound);
          expect(lead!.sets, `${experience} ${o.title} ${g}`).toBeGreaterThanOrEqual(Math.min(5, Math.ceil(0.4 * total)) - 1);   // tolerance: rounding at the cap
          expect(lead!.sets).toBeGreaterThanOrEqual(3);
        }
      }
    }
  });

  it('never gives one exercise more than 5 sets in a session, isolation more than 4, or calves and core more than 3', () => {
    for (const o of run({ experience: 'years', days: 5, minutes: 120, goal: 'gain' }).options) {
      for (const e of exercises(o)) {
        expect(e.sets, `${o.title} ${e.info.name}`).toBeLessThanOrEqual(/Calf|Plank|Leg Raise|Crunch/.test(e.info.name) ? 3 : e.info.compound ? 5 : 4);
      }
    }
  });
});

describe('5.3 reps and rest by tier', () => {
  const strength = () => run({ goal: 'strength', days: 3, minutes: 90 }).options[0]!;
  const by = (o: PlanOption, name: string) => exercises(o).find((e) => e.info.name === name)!;

  it('main lifts 3–5 and 180 s for strength, other compounds 6–10 and 120 s, isolation 10–15 and 75 s', () => {
    const o = strength();
    expect(by(o, 'Barbell Squat')).toMatchObject({ reps: '3-5', restSec: 180 });
    expect(by(o, 'Barbell Bench Press - Medium Grip')).toMatchObject({ reps: '3-5', restSec: 180 });
    expect(by(o, 'Seated Cable Rows')).toMatchObject({ reps: '6-10', restSec: 120 });
    expect(by(o, 'Dumbbell Bicep Curl')).toMatchObject({ reps: '10-15', restSec: 75 });
  });

  it('new lifters do 8–12 on compounds, whatever the goal', () => {
    for (const e of exercises(run({ goal: 'strength', experience: 'new', minutes: 90 }).options[0]!).filter((x) => x.info.compound)) expect(e.reps).toBe('8-12');
  });

  it('never puts an isolation exercise in a compound slot (a band pull-apart for a row, a lateral raise for a press)', () => {
    for (const joints of [[], ['elbow'], ['shoulder-overhead'], ['shoulder'], ['knee']] as Joint[][]) {
      for (const equipment of ['gym', 'home', 'bodyweight'] as const) {
        for (const o of run({ equipment, days: 4 }, joints).options) {
          for (const e of exercises(o)) {
            if (e.info.compound === false) expect(['10-15', '30-45'], `${equipment} ${joints} ${e.info.name}`).toContain(String(e.reps));
          }
        }
      }
    }
    expect(run({ equipment: 'home', days: 3 }, ['elbow']).options.flatMap(exercises).map((e) => e.info.name)).not.toContain('Band Pull Apart');
  });
});

describe('5.3 the why lines are true', () => {
  it('says the cause of each left-out slot: limits, equipment or level', () => {
    expect(run({ equipment: 'home' }, ['knee']).options[0]?.why.join(' ') ?? '').not.toMatch(/with your equipment/);
    expect(run({ equipment: 'bodyweight', days: 3 }).options[0]!.why.join(' ')).toMatch(/No biceps curl with your equipment \(bodyweight\)/);
    expect(run({ experience: 'new', days: 3 }).options[0]!.why.join(' ')).toMatch(/No hip hinge simple enough for a new lifter yet/);
    expect(run({ days: 3 }, ['wrist']).options[0]!.why.join(' ')).toMatch(/instead of Barbell Bench Press - Medium Grip, to protect your wrist/);
  });

  it('gives the reps actually used, not the goal\'s headline', () => {
    expect(run({ goal: 'strength', experience: 'new' }).options[0]!.why.join(' ')).toMatch(/Reps: 8–12 on other compound lifts, 10–15 on isolation — to build strength/);
    expect(run({ goal: 'strength', minutes: 90 }).options[0]!.why.join(' ')).toMatch(/Reps: 3–5 on main lifts, 6–10 on other compound lifts, 10–15 on isolation/);
  });

  it('describes the days and the heavy lower lifts from the plan itself', () => {
    const w = run({ days: 3, minutes: 90 }).options[0]!.why.join(' ');
    expect(w).toMatch(/3 sessions a week: Mon, Wed, Fri\./);
    expect(w).toMatch(/Chest, back, legs and shoulders are each trained 3 times a week\./);
    const bw = run({ equipment: 'bodyweight', days: 3 }).options[0]!.why.join(' ');
    expect(bw).toMatch(/Chest, back and legs are each trained 3 times a week\./);   // no shoulder work, so shoulders are not claimed
    expect(bw).not.toMatch(/shoulders are each/);
    expect(w).toMatch(/The heavy lower-body lifts are on Mon and Fri, never on back-to-back days\./);
    expect(run({ experience: 'new', days: 3 }).options[0]!.why.join(' ')).not.toMatch(/heavy lower-body lifts/);   // no barbell lifts for a new lifter
  });

  it('says "below the usual range" only when weekly sets really are', () => {
    const roomy = run({ days: 4, minutes: 90 }).options.filter((o) => o.days >= 3);
    for (const o of roomy) expect(o.why.join(' ')).not.toMatch(/Below the usual/);
    const tight = run({ days: 3, minutes: 35 }).options[0]!;
    expect(tight.why.join(' ')).toMatch(/Below the usual 10–16 weekly sets for .*\(to fit 35 minutes\)\./);
    const named = [...tight.why.join(' ').matchAll(/(\w+) \(to fit 35 minutes\)/g)].map((m) => m[1]) as (keyof PlanOption['weeklySets'])[];
    expect(named.length).toBeGreaterThan(0);
    for (const g of named) expect(tight.weeklySets[g]!).toBeLessThan(10);
  });
});

describe('5.3 time', () => {
  it('drops an option still over 1.25 times the minutes after scaling', () => {
    for (const o of run({ days: 4, minutes: 35 }).options) expect(o.minutes).toBeLessThanOrEqual(35 * 1.25);
  });

  it('offers one minimum option for 30 minutes or less when nothing else fits, flagged, with the message', () => {
    const r = run({ days: 3, minutes: 25 });
    expect(r.message).toBe('25 minutes is too short for a full plan; 35–45 minutes works for most.');
    expect(r.options).toHaveLength(1);
    expect(r.options[0]).toMatchObject({ minimum: true, id: 'minimum' });
    for (const rt of r.options[0]!.routines) {
      expect(rt.exercises).toHaveLength(3);
      for (const e of rt.exercises) expect([2, 3]).toContain(e.sets);
    }
    expect(r.options[0]!.why.join(' ')).toMatch(/A minimum plan/);
    expect(r.options[0]!.why.join(' ')).toMatch(/\(the minimum plan\)/);
  });

  it('gives a message with no minimum option above 30 minutes', () => {
    const r = run({ days: 3, minutes: 31 });
    for (const o of r.options) expect(o.minimum).toBeUndefined();
    if (!r.options.length) expect(r.message).toMatch(/31 minutes is too short/);
  });
});

describe('5.3 bodyweight, and the new tags', () => {
  it('names the equipment and suggests a band or doorway bar for the work it cannot do', () => {
    const w = run({ equipment: 'bodyweight', days: 3 }).options[0]!.why.join(' ');
    expect(w).toMatch(/\(bodyweight\)/);
    expect(w).toMatch(/resistance band or a doorway pull-up bar would add vertical pulls, shoulder and arm work/);
    expect(run({ equipment: 'gym' }).options[0]!.why.join(' ')).not.toMatch(/doorway/);
  });

  it('keeps bench dips out of a new lifter\'s plan (level 2), and lunges flagged as spine-loading', () => {
    expect(info(resolveExercise(lib, 'bench dips')!).level).toBe(2);
    for (const equipment of ['gym', 'home', 'bodyweight'] as const) {
      expect(run({ experience: 'new', equipment, days: 4 }).options.flatMap(exercises).map((e) => e.info.name)).not.toContain('Bench Dips');
    }
    expect(info(resolveExercise(lib, 'Dumbbell Lunges')!).joints).toContain('spine-load');
  });
});
