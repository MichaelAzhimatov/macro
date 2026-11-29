// 5.4 safety-rules — tests: a good plan passes, and every rule has a failing case (invented plans)
import { describe, expect, it } from 'vitest';
import type { Routine } from '../../2-training/2.2-routines';
import { A, B, C, GOOD, GOOD_WEEK, SOME, ex, id, lib } from './fixtures';
import { checkPlan, type Finding, type Profile, type Schedule } from './index';

const run = (routines: Routine[] = GOOD, week: Schedule = GOOD_WEEK, profile: Profile = SOME) => checkPlan(routines, week, profile, lib);
const rules = (f: Finding[]) => f.map((x) => x.rule);
const find = (f: Finding[], rule: string) => f.find((x) => x.rule === rule);
const swapIn = (r: Routine, ...exercises: Routine['exercises']): Routine => ({ ...r, exercises });

describe('5.4 a good plan', () => {
  it('passes a 3-day plan with rest between sessions', () => {
    expect(run()).toEqual([]);
  });
  it('lists blocks before warnings', () => {
    const f = run(GOOD, { mon: ['a'], tue: ['c'], wed: ['b'] });
    const sev = f.map((x) => x.severity);
    expect(sev).toContain('block');
    expect(sev).toContain('warn');
    expect(sev.lastIndexOf('block')).toBeLessThan(sev.indexOf('warn'));
  });
});

describe('5.4 doctor and joints', () => {
  it('stops everything with "speak with a doctor first" on a red flag', () => {
    const f = run(GOOD, GOOD_WEEK, { ...SOME, limits: { joints: [], redFlags: ['chest pain'] } });
    expect(f).toHaveLength(1);
    expect(f[0]).toMatchObject({ rule: 'red-flag', severity: 'block' });
    expect(f[0]!.reason).toMatch(/speak with a doctor first/i);
  });

  it('blocks an exercise that stresses a limited joint, with a swap that does not', () => {
    const f = run(GOOD, GOOD_WEEK, { ...SOME, limits: { joints: ['knee'], redFlags: [] } });
    const hit = f.filter((x) => x.rule === 'joint-limit');
    expect(hit.map((x) => x.where).join()).toMatch(/Barbell Squat/);
    expect(hit.every((x) => x.severity === 'block')).toBe(true);
    expect(hit.find((x) => /Barbell Squat/.test(x.where))!.fix).toMatch(/^(Swap for|Leave it out)/);
    expect(hit.map((x) => x.where).join()).toMatch(/Leg Press/);
  });

  it('swaps an overhead press for a lateral raise when the shoulder is limited overhead', () => {
    const f = run(GOOD, GOOD_WEEK, { ...SOME, limits: { joints: ['shoulder-overhead'], redFlags: [] } });
    const press = f.find((x) => x.rule === 'joint-limit' && /Barbell Shoulder Press/.test(x.where))!;
    expect(press).toMatchObject({ severity: 'block', fix: 'Swap for Side Lateral Raise' });
  });

  it('blocks a loaded shoulder, hip or ankle exercise too', () => {
    const where = (j: 'shoulder' | 'hip' | 'ankle') => run(GOOD, GOOD_WEEK, { ...SOME, limits: { joints: [j], redFlags: [] } }).filter((x) => x.rule === 'joint-limit').map((x) => x.where).join(' | ');
    expect(where('shoulder')).toMatch(/Dumbbell Bench Press/);
    expect(where('hip')).toMatch(/Barbell Deadlift/);
    expect(where('ankle')).toMatch(/Barbell Squat/);
  });

  it('says when nothing safe is left, and suggests leaving it out', () => {
    const r = swapIn(A, ex('Pullups', 3), ex('Dumbbell Bench Press', 4));
    const f = run([r], { mon: ['a'] }, { ...SOME, limits: { joints: ['elbow', 'shoulder-overhead', 'wrist', 'knee', 'spine-load'], redFlags: [] } });
    expect(f.filter((x) => x.rule === 'joint-limit').every((x) => x.fix)).toBe(true);
  });
});

describe('5.4 spinal loading', () => {
  const heavy = (name: string) => ex(name, 3, 5);

  it('blocks a deadlift on Monday followed by Zercher squats on Tuesday', () => {
    const dl = swapIn(A, heavy('Barbell Deadlift'), ex('Dumbbell Bench Press', 4));
    const zs: Routine = { ...B, id: 'z', name: 'Zercher day', exercises: [heavy('Zercher Squats'), ex('Machine Bench Press', 4)] };
    expect(find(run([dl, zs], { mon: ['a'], tue: ['z'] }), 'spine-days')).toMatchObject({ severity: 'block', where: 'Mon → Tue' });
  });

  it('blocks two heavy spinal lifts in one session', () => {
    const r = swapIn(A, heavy('Barbell Squat'), heavy('Barbell Deadlift'));
    expect(find(run([r], { mon: ['a'] }), 'spine-session')).toMatchObject({ severity: 'block' });
  });

  it('warns for a heavy spinal lift plus a lighter one (over 8 reps)', () => {
    const r = swapIn(A, heavy('Barbell Squat'), ex('Romanian Deadlift', 3, 12));
    expect(find(run([r], { mon: ['a'] }), 'spine-session')).toMatchObject({ severity: 'warn' });
  });

  it('does not count a machine, a cable, or high-rep work as heavy', () => {
    const r = swapIn(A, ex('Barbell Squat', 3, 12), ex('Bent Over Barbell Row', 3, 10));
    expect(rules(run([r], { mon: ['a'] }))).not.toContain('spine-session');
  });

  it('blocks heavy spinal lifts on back-to-back days, Sunday to Monday too', () => {
    expect(find(run(GOOD, { mon: ['a'], tue: ['c'] }), 'spine-days')).toMatchObject({ severity: 'block', where: 'Mon → Tue' });
    expect(find(run(GOOD, { sun: ['c'], mon: ['a'] }), 'spine-days')!.where).toBe('Sun → Mon');
    expect(rules(run(GOOD, { mon: ['a'], wed: ['c'] }))).not.toContain('spine-days');
  });
});

describe('5.4 recovery, order and volume', () => {
  it('warns when a muscle group is trained hard on consecutive days', () => {
    const f = find(run(GOOD, { mon: ['a'], tue: ['b'], fri: ['c'] }), 'recovery-48h');
    expect(f).toMatchObject({ severity: 'warn', where: 'Mon → Tue' });
    expect(f!.reason).toMatch(/48/);
  });

  it('warns when a compound lift comes after isolation work', () => {
    const r = swapIn(A, ex('Side Lateral Raise', 3), ex('Barbell Squat', 4, 5));
    const f = find(run([r], { mon: ['a'] }), 'compound-first');
    expect(f).toMatchObject({ severity: 'warn' });
    expect(f!.where).toMatch(/Full body A/);
  });

  it('warns when a main muscle group gets no work in the week, unless the user skips it', () => {
    const chestOnly = [swapIn(A, ex('Dumbbell Bench Press', 12))];
    const none = (profile: Profile) => run(chestOnly, { mon: ['a'] }, profile).filter((x) => x.rule === 'no-group').map((x) => x.where);
    expect(none(SOME)).toEqual(['back', 'legs', 'shoulders']);
    expect(none({ ...SOME, skip: ['legs'] })).toEqual(['back', 'shoulders']);
    expect(run(chestOnly, { mon: ['a'] }).find((x) => x.rule === 'no-group')).toMatchObject({ severity: 'warn', reason: 'No back work this week.' });
    expect(rules(run(GOOD))).not.toContain('no-group');
    expect(run([], {})).toEqual([]);
  });

  it('warns for weekly sets outside the range for the experience level, and only for groups that are trained', () => {
    const low = run(GOOD, GOOD_WEEK, { ...SOME, experience: 'years' }).filter((x) => x.rule === 'weekly-sets');
    expect(low.length).toBeGreaterThan(0);
    expect(low[0]!.reason).toMatch(/12.20/);
    const high = run(GOOD, GOOD_WEEK, { ...SOME, experience: 'new' }).filter((x) => x.rule === 'weekly-sets');
    expect(high.length).toBeGreaterThan(0);
    expect(high.every((x) => /above/.test(x.reason))).toBe(true);
    expect(run([swapIn(A, ex('Dumbbell Bench Press', 20))], { mon: ['a'] }).filter((x) => x.rule === 'weekly-sets').map((x) => x.where)).toEqual(['chest']);
  });

  it('warns for more than 10 sets of one muscle group in a session', () => {
    const f = find(run([swapIn(A, ex('Dumbbell Bench Press', 6), ex('Machine Bench Press', 6))], { mon: ['a'] }), 'session-sets');
    expect(f).toMatchObject({ severity: 'warn' });
    expect(f!.reason).toMatch(/12 sets/);
  });
});

describe('5.4 rest and load', () => {
  it('blocks a plan with no rest day, and warns when a new lifter has fewer than two', () => {
    const all: Schedule = { mon: ['a'], tue: ['b'], wed: ['c'], thu: ['a'], fri: ['b'], sat: ['c'], sun: ['a'] };
    expect(find(run(GOOD, all), 'rest-days')).toMatchObject({ severity: 'block' });
    const six = { ...all, sun: [] };
    expect(find(run(GOOD, six), 'rest-days')).toBeUndefined();
    expect(find(run(GOOD, six, { ...SOME, experience: 'new' }), 'rest-days')).toMatchObject({ severity: 'warn' });
  });

  it('warns when a load is more than 10 % above what the user lifts now', () => {
    const plan = (load: number) => [swapIn(A, ex('Barbell Squat', 4, 5, load), ex('Dumbbell Bench Press', 4))];
    const profile: Profile = { ...SOME, currentLoads: { [id('Barbell Squat')]: 100 } };
    expect(find(run(plan(115), { mon: ['a'] }, profile), 'load-jump')).toMatchObject({ severity: 'warn' });
    expect(find(run(plan(115), { mon: ['a'] }, profile), 'load-jump')!.reason).toMatch(/15 %/);
    expect(rules(run(plan(110), { mon: ['a'] }, profile))).not.toContain('load-jump');
    expect(rules(run(plan(150), { mon: ['a'] }, SOME))).not.toContain('load-jump');
  });
});

describe('5.4 new lifters and missing data', () => {
  it('warns when a new lifter gets a technical (level 3) lift, with a swap', () => {
    const r = swapIn(A, ex('Front Barbell Squat', 4, 5), ex('Dumbbell Bench Press', 4));
    const f = find(run([r], { mon: ['a'] }, { ...SOME, experience: 'new' }), 'new-lifter-level');
    expect(f).toMatchObject({ severity: 'warn' });
    expect(f!.fix).toMatch(/Goblet Squat|Leg Press/);
  });

  it('asks, as a block, about an exercise with no safety data when a joint limit is active', () => {
    const r = swapIn(A, ex('Cable Crunch', 3), ex('Dumbbell Bench Press', 4));
    const knee: Profile = { ...SOME, limits: { joints: ['knee'], redFlags: [] } };
    const f = run([r], { mon: ['a'] }, knee).find((x) => x.rule === 'unknown-joint')!;
    expect(f).toMatchObject({ severity: 'block', fix: 'Swap it or confirm it.' });
    expect(f.reason).toBe('Is Cable Crunch OK for your knee? We have no safety data for it.');
    const ok = run([r], { mon: ['a'] }, { ...knee, confirmed: [id('Cable Crunch')] });
    expect(rules(ok)).not.toContain('unknown-joint');
    expect(ok.find((x) => x.rule === 'no-data')).toMatchObject({ severity: 'warn' });
    expect(rules(run([r], { mon: ['a'] }))).not.toContain('unknown-joint');   // no limit, no question
  });

  it('reports exercises with no safety data in one finding, and says the rules are cautious', () => {
    const r = swapIn(A, ex('Cable Crunch', 3), { exerciseId: 'x:mine', sets: 3, reps: 10, restSec: 60 }, ex('Dumbbell Bench Press', 4));
    const f = run([r], { mon: ['a'] }).filter((x) => x.rule === 'no-data');
    expect(f).toHaveLength(1);
    expect(f[0]!.reason).toMatch(/Cable Crunch/);
    expect(f[0]!.reason).toMatch(/x:mine/);
    expect(f[0]!.reason).toMatch(/cautious/);
  });

  it('does nothing for an empty plan or an unknown routine id on the schedule', () => {
    expect(run([], {})).toEqual([]);
    expect(run(GOOD, { mon: ['zzz'] }).map((x) => x.rule)).toEqual(['unknown-routine']);
  });
});
