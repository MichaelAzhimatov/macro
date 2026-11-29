// 5.4 safety-rules — the rules as a table: each takes the prepared plan and returns findings in words
import { groupsOf, type Group } from '../../2-training/2.1-exercise-library';
import { safeSwap } from './swap';
import type { Ctx, Day, Finding, Item, Profile, Weekday } from './types';

/** Weekly hard sets per muscle group by experience (min, max). Core is not ranged: it is trained a little by most lifts. */
export const WEEKLY: Record<Profile['experience'], [number, number]> = { new: [6, 10], some: [10, 16], years: [12, 20] };
const MAIN: Group[] = ['chest', 'back', 'legs', 'shoulders'];   // trained every week unless the user skips one
const RANGED: Group[] = [...MAIN, 'arms'];
const MAX_SESSION_SETS = 10;
const MAX_LOAD_JUMP = 0.1;
const HEAVY_REPS = 8;
const FREE_WEIGHT = (e: { equipment: string }) => !['machine', 'cable'].includes(e.equipment);

export const label = (d: Weekday) => d[0]!.toUpperCase() + d.slice(1);
export const topOf = (reps: number | string) => (typeof reps === 'number' ? reps : Number(reps.split('-')[1] ?? reps));
const items = (r: Day['routines'][number], c: Ctx): Item[] => r.exercises.map((ex) => ({ routine: r, ex, info: c.lib.byId.get(ex.exerciseId), topReps: topOf(ex.reps) }));
const dayItems = (d: Day, c: Ctx) => d.routines.flatMap((r) => items(r, c));
const nameOf = (i: Item) => i.info?.name ?? i.ex.exerciseId;
const spine = (i: Item) => i.info?.joints?.includes('spine-load') ?? false;
/** Heavy spinal lift: tagged spine-load, free weight, compound, and 8 reps or fewer at the top of the range. */
const heavy = (i: Item) => spine(i) && FREE_WEIGHT(i.info!) && i.info!.compound === true && i.topReps <= HEAVY_REPS;
const pairs = (c: Ctx) => c.days.map((d, i) => [d, c.days[(i + 1) % 7]!] as const);   // Sunday to Monday included
const arrow = (a: Day, b: Day) => `${label(a.day)} → ${label(b.day)}`;
const setsByGroup = (xs: Item[]) => {
  const m = new Map<Group, number>();
  for (const i of xs) for (const g of i.info ? groupsOf(i.info) : []) m.set(g, (m.get(g) ?? 0) + i.ex.sets);
  return m;
};
const swapText = (c: Ctx, i: Item) => { const s = safeSwap(c.lib, i.ex.exerciseId, c.profile.limits.joints); return s ? `Swap for ${s.name}` : 'Leave it out of the plan'; };

/** Scheduled exercises (once each) whose joints are unknown: not in the library, or untagged. */
const unknownItems = (c: Ctx): Item[] => {
  const seen = new Set<string>();
  return c.scheduled.flatMap((r) => items(r, c)).filter((i) => (!i.info || i.info.joints === undefined) && !seen.has(i.ex.exerciseId) && !!seen.add(i.ex.exerciseId));
};

type Rule = (c: Ctx) => Finding[];

export const RULES: Rule[] = [
  // a schedule that names a routine we do not have cannot be checked
  (c) => c.missing.map((m) => ({ rule: 'unknown-routine', severity: 'block', where: label(m.day), reason: `No routine "${m.id}" to check.` })),

  // an exercise that stresses a joint the user listed (from Health)
  (c) => c.scheduled.flatMap((r) => items(r, c).filter((i) => i.info?.joints?.some((j) => c.profile.limits.joints.includes(j))).map((i): Finding => ({
    rule: 'joint-limit', severity: 'block', where: `${r.name} · ${nameOf(i)}`,
    reason: `${nameOf(i)} stresses your ${i.info!.joints!.filter((j) => c.profile.limits.joints.includes(j)).join(', ')}, which you listed as a limit.`,
    fix: swapText(c, i),
  }))),

  // at most one heavy spinal lift per session
  (c) => c.scheduled.flatMap((r): Finding[] => {
    const xs = items(r, c), h = xs.filter(heavy), light = xs.filter((i) => spine(i) && !heavy(i));
    if (h.length >= 2) return [{ rule: 'spine-session', severity: 'block', where: r.name, reason: `${h.map(nameOf).join(' and ')} both load the spine heavily in one session.`, fix: 'Keep one heavy spinal lift per session and move the other to another day.' }];
    return h.length === 1 && light.length ? [{ rule: 'spine-session', severity: 'warn', where: r.name, reason: `${nameOf(h[0]!)} plus ${light.map(nameOf).join(', ')} stack spinal load in one session.`, fix: 'Swap the lighter spinal lift for a machine or cable version.' }] : [];
  }),

  // and not on back-to-back days
  (c) => pairs(c).filter(([a, b]) => dayItems(a, c).some(heavy) && dayItems(b, c).some(heavy)).map(([a, b]): Finding => ({
    rule: 'spine-days', severity: 'block', where: arrow(a, b), reason: 'Heavy spinal lifts on back-to-back days leave the spine no time to recover.', fix: 'Leave at least one day between them.',
  })),

  // at least one full rest day (two for a new lifter)
  (c) => {
    const rest = c.days.filter((d) => d.routines.length === 0).length;
    if (rest === 0) return [{ rule: 'rest-days', severity: 'block', where: 'week', reason: 'No rest day in the week.', fix: 'Take at least one full rest day.' }];
    return c.profile.experience === 'new' && rest < 2 ? [{ rule: 'rest-days', severity: 'warn', where: 'week', reason: `Only ${rest} rest day; new lifters need two.`, fix: 'Take two rest days a week.' }] : [];
  },

  // the same muscle group not trained hard on consecutive days (48 h)
  (c) => pairs(c).flatMap(([a, b]): Finding[] => {
    const [x, y] = [setsByGroup(dayItems(a, c)), setsByGroup(dayItems(b, c))];
    const both = [...x].filter(([g, n]) => n >= 3 && (y.get(g) ?? 0) >= 3).map(([g]) => g);
    return both.length ? [{ rule: 'recovery-48h', severity: 'warn', where: arrow(a, b), reason: `${both.join(', ')} trained hard on both days; muscles need about 48 h to recover.`, fix: 'Move one session or train different muscles on the second day.' }] : [];
  }),

  // big lifts first, isolation after
  (c) => c.scheduled.flatMap((r): Finding[] => {
    const xs = items(r, c), iso = xs.findIndex((i) => i.info?.compound === false);
    const late = iso < 0 ? undefined : xs.slice(iso + 1).find((i) => i.info?.compound === true);
    return late ? [{ rule: 'compound-first', severity: 'warn', where: r.name, reason: `${nameOf(late)} comes after isolation work (${nameOf(xs[iso]!)}); big lifts are best done fresh.`, fix: 'Put compound lifts first.' }] : [];
  }),

  // weekly hard sets per muscle group within the range for the experience level; main groups must appear
  (c) => {
    const week = setsByGroup(c.days.flatMap((d) => dayItems(d, c)));
    const [min, max] = WEEKLY[c.profile.experience];
    const none = c.scheduled.length === 0 ? [] : MAIN.filter((g) => !week.has(g) && !c.profile.skip?.includes(g)).map((g): Finding => ({
      rule: 'no-group', severity: 'warn', where: g, reason: `No ${g} work this week.`, fix: `Add ${g} exercises, or skip ${g} on purpose.`,
    }));
    return [...none, ...RANGED.filter((g) => week.has(g) && (week.get(g)! < min || week.get(g)! > max)).map((g): Finding => ({
      rule: 'weekly-sets', severity: 'warn', where: g,
      reason: `${week.get(g)} weekly sets for ${g} is ${week.get(g)! < min ? 'below' : 'above'} the ${min}–${max} range for ${c.profile.experience === 'new' ? 'new lifters' : `lifters with ${c.profile.experience === 'some' ? 'some' : 'years of'} experience`}.`,
      fix: week.get(g)! < min ? 'Add sets for this muscle.' : 'Trim sets for this muscle.',
    }))];
  },

  // at most 10 sets for one muscle group in a session
  (c) => c.scheduled.flatMap((r) => [...setsByGroup(items(r, c))].filter(([, n]) => n > MAX_SESSION_SETS).map(([g, n]): Finding => ({
    rule: 'session-sets', severity: 'warn', where: `${r.name} · ${g}`, reason: `${n} sets for ${g} in one session is more than ${MAX_SESSION_SETS}.`, fix: 'Move some sets to another day.',
  }))),

  // load rises at most 10 % over what the user lifts now
  (c) => c.scheduled.flatMap((r) => items(r, c).filter((i) => i.ex.load !== undefined && c.profile.currentLoads?.[i.ex.exerciseId] && i.ex.load > c.profile.currentLoads[i.ex.exerciseId]! * (1 + MAX_LOAD_JUMP)).map((i): Finding => {
    const now = c.profile.currentLoads![i.ex.exerciseId]!;
    return { rule: 'load-jump', severity: 'warn', where: `${r.name} · ${nameOf(i)}`, reason: `Load rises ${Math.round((i.ex.load! / now - 1) * 100)} % (${now} → ${i.ex.load}); keep weekly jumps to 10 % or less.`, fix: `Start at ${Math.round(now * (1 + MAX_LOAD_JUMP))}.` };
  })),

  // new lifters start with simpler variants
  (c) => c.profile.experience !== 'new' ? [] : c.scheduled.flatMap((r) => items(r, c).filter((i) => i.info?.level === 3).map((i): Finding => ({
    rule: 'new-lifter-level', severity: 'warn', where: `${r.name} · ${nameOf(i)}`, reason: `${nameOf(i)} is a technical lift; new lifters do better with machines or simpler variants.`, fix: swapText(c, i),
  }))),

  // no safety data and an active limit: ask, never assume
  (c) => !c.profile.limits.joints.length ? [] : unknownItems(c).filter((i) => !c.profile.confirmed?.includes(i.ex.exerciseId)).map((i): Finding => ({
    rule: 'unknown-joint', severity: 'block', where: `${i.routine.name} · ${nameOf(i)}`,
    reason: `Is ${nameOf(i)} OK for your ${c.profile.limits.joints.join(', ')}? We have no safety data for it.`, fix: 'Swap it or confirm it.',
  })),

  // exercises with no safety data (none asked about above): the rules cannot check their joints
  (c) => {
    const ask = c.profile.limits.joints.length > 0;
    const unknown = [...new Set(unknownItems(c).filter((i) => !ask || c.profile.confirmed?.includes(i.ex.exerciseId)).map(nameOf))];
    return unknown.length ? [{ rule: 'no-data', severity: 'warn', where: 'plan', reason: `No safety data for ${unknown.join(', ')}; the rules are cautious with these and could not check their joints.` }] : [];
  },
];
