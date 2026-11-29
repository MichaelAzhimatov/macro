// 5.3 plan-builder — builds the plan options: pick exercises, spread sets, make routines, check with 5.4
import { groupsOf, type Group, type Library } from '../../2-training/2.1-exercise-library';
import type { Routine } from '../../2-training/2.2-routines';
import { WEEK, checkPlan, type Finding, type Profile, type Schedule } from '../5.4-safety-rules';
import { allocate, type Item } from './allocate';
import { pick, type Lost } from './pick';
import {
  ALLOWED, BELOW, CARDIO, DELOAD, EQUIPMENT_SLOTS, FREQUENCY, LOST, MAIN_LIFTS, MESSAGE, MINIMUM, NEEDS_EQUIPMENT, STAND_IN, OVER_TIME, REPS, REPS_NEW, REPS_TIMED, REST, REST_WHY,
  SETS, SLOTS, TEMPLATES, WARMUP_MIN, WORK_SEC, type Equipment, type Experience, type Goal, type Template,
} from './templates';
import { describePlan, repsLine, weeklyLine } from './why';

export interface TrainingIntake { goal: Goal; days: number; minutes: number; equipment: Equipment; experience: Experience }
export interface PlanOption {
  id: string; title: string; days: number; schedule: Schedule; routines: Routine[];
  weeklySets: Partial<Record<Group, number>>; restDays: number; minutes: number; deload: string; why: string[];
  facts: { frequency: string; rest: string; cardio?: string };
  findings: Finding[];   // warnings left over; an option never has blocks
  minimum?: boolean;     // the bare-minimum plan for very short sessions
}
type Cause = Lost | 'time' | 'rules';
export interface PlanResult { options: PlanOption[]; message?: string; dropped: { id: string; cause: Cause; reasons: string[] }[] }
type Sess = { name: string; needs: string[]; items: Item[] };

const label = (d: string) => d[0]!.toUpperCase() + d.slice(1);
const restSec = (r: TrainingIntake, i: Item) => (REST[r.goal] ?? REST.default!)[i.tier];
const minutesOf = (r: TrainingIntake, items: Item[]) => Math.round(WARMUP_MIN + items.reduce((m, i) => m + (i.sets * (WORK_SEC + restSec(r, i))) / 60, 0));
/** At least 3 exercises, and a compound for each thing the session is for (a push and a pull for upper, and so on). */
const complete = (s: Sess) => s.items.length >= 3 && s.needs.every((n) => s.items.some((i) => i.need === n));

/** Pick an exercise for every slot; say, by cause, what had to be left out. */
function fill(t: Template, r: TrainingIntake, profile: Profile, lib: Library) {
  const ctx = { lib, experience: r.experience, equipment: r.equipment, limits: profile.limits.joints, used: new Set<string>(), session: new Set<string>() };
  const why: string[] = [], lost: { cause: Lost; slot: string }[] = [];
  const sessions: Sess[] = t.sessions.map((s) => ({ name: s.name, needs: s.needs, items: (ctx.session.clear(), s.slots).flatMap((id): Item[] => {
    const slot = SLOTS[id]!, { exercise, avoided, lost: cause } = pick(slot, ctx);
    if (!exercise) { lost.push({ cause: cause!, slot: id }); why.push(LOST[cause!](slot.label, s.name, { limits: ctx.limits.join(', '), equipment: r.equipment })); return []; }
    if (exercise.note && !why.includes(`${exercise.name}: ${exercise.note}.`)) why.push(`${exercise.name}: ${exercise.note}.`);
    if (id === 'vpull' && exercise.pattern !== 'v-pull' && !why.includes(STAND_IN)) why.push(STAND_IN);
    if (avoided) why.push(`${s.name}: ${exercise.name} instead of ${avoided.name}, to protect your ${avoided.joints!.filter((j) => ctx.limits.includes(j)).join(', ')}.`);
    const tier = slot.kind === 'isolation' ? 'isolation' : MAIN_LIFTS.has(exercise.name) ? 'main' : 'compound';
    return [{ slotId: id, exerciseId: exercise.id, name: exercise.name, group: slot.group, muscles: groupsOf(exercise), kind: slot.kind, tier, timed: exercise.kind === 'timed', need: slot.need, cap: slot.cap, sets: 3 }];
  }) }));
  return { sessions, why, lost };
}

/** Too long for the minutes: fewer sets first (down to half), then drop the last isolation slot of the longest session. */
function fitTime(sessions: Sess[], r: TrainingIntake) {
  let scale = 1, trimmed = false;
  const fits = () => [1, 0.9, 0.8, 0.7, 0.6, 0.5].some((k) => { scale = k; allocate(sessions.map((s) => s.items), r.experience, k); return sessions.every((s) => minutesOf(r, s.items) <= r.minutes); });
  while (!fits()) {
    const long = sessions.filter((s) => s.items.some((i) => i.kind === 'isolation')).sort((x, y) => minutesOf(r, y.items) - minutesOf(r, x.items))[0];
    if (!long) break;
    long.items.splice(long.items.map((i) => i.kind).lastIndexOf('isolation'), 1);
    trimmed = true;
  }
  return { scale, trimmed };
}

function build(t: Template, r: TrainingIntake, profile: Profile, lib: Library, minimum = false): PlanOption | { id: string; cause: Cause; reasons: string[] } {
  const { sessions, why, lost } = fill(t, r, profile, lib);
  const drop = (cause: Cause, reasons: string[]) => ({ id: t.id, cause, reasons });
  if (!sessions.every(complete)) return drop(lost[0]?.cause ?? 'limits', ['a session would have fewer than 3 exercises or miss a push, pull or lower lift']);
  let scale = 1, trimmed = false;
  if (minimum) { const n = sessions.some((s) => minutesOf(r, s.items.map((i) => ({ ...i, sets: SETS.minimum }))) > r.minutes) ? 2 : SETS.minimum; sessions.forEach((s) => s.items.forEach((i) => { i.sets = n; })); }
  else ({ scale, trimmed } = fitTime(sessions, r));
  if (!sessions.every(complete) || (!minimum && Math.max(...sessions.map((s) => minutesOf(r, s.items))) > OVER_TIME * r.minutes)) return drop('time', [`longer than ${r.minutes} minutes`]);
  const routines: Routine[] = sessions.map((s, n) => ({ id: `${t.id}-${n + 1}`, name: s.name, exercises: s.items.map((i) => ({
    exerciseId: i.exerciseId, sets: i.sets, restSec: restSec(r, i), reps: i.timed ? REPS_TIMED : (r.experience === 'new' ? REPS_NEW : REPS[r.goal] ?? REPS.default!)[i.tier] })) }));
  const schedule: Schedule = Object.fromEntries(t.days.map((d, n) => [d, [routines[n]!.id]]));
  const findings = checkPlan(routines, schedule, profile, lib);
  if (findings.some((f) => f.severity === 'block')) return drop('rules', findings.filter((f) => f.severity === 'block').map((f) => f.reason));
  const weeklySets: Partial<Record<Group, number>> = {};
  for (const i of sessions.flatMap((s) => s.items)) weeklySets[i.group] = (weeklySets[i.group] ?? 0) + i.sets;
  const minutes = Math.max(...sessions.map((s) => minutesOf(r, s.items)));
  const lostBy = new Map([...lost].reverse().map((l) => [SLOTS[l.slot]!.group, l.cause] as const));   // the first slot lost in each group
  const gaps = lost.filter((l) => l.cause === 'equipment' && EQUIPMENT_SLOTS.includes(l.slot));
  const lines = [...describePlan(sessions, t.days), repsLine(r.goal, r.experience, sessions), ...weeklyLine(weeklySets, r.experience, (g) => (lostBy.has(g) ? BELOW[lostBy.get(g)!] : minimum ? 'the minimum plan' : scale < 1 ? `to fit ${r.minutes} minutes` : 'too few exercises of that kind')), ...why];
  if (r.experience === 'new') lines.push('New lifters start with machines and simpler lifts; heavier barbell lifts come later.');
  if (trimmed) lines.push(`To fit ${r.minutes} minutes, some isolation work is left out.`);
  if (gaps.length) lines.push(NEEDS_EQUIPMENT);
  if (minimum) lines.push(`A minimum plan: three big lifts a session, to keep you ticking over. ${MESSAGE.time(r.minutes)}`);
  if (minutes > r.minutes) lines.push(`About ${minutes} minutes a session, a little over the ${r.minutes} you have.`);
  const rest = WEEK.filter((d) => !schedule[d]), f = FREQUENCY[r.goal];
  return {
    id: t.id, title: minimum ? `Minimum plan, ${t.days.length} days` : `${t.days.length}-day ${t.name}`, days: t.days.length, schedule, routines, weeklySets,
    restDays: rest.length, minutes, deload: DELOAD[r.experience], why: lines, findings, ...(minimum && { minimum }),
    facts: {
      frequency: `At least ${f.min} days a week to make progress at ${f.goal}; ${f.sweet[r.experience]} is the sweet spot for you.${t.days.length < f.min ? ' This plan is below that.' : ''}`,
      rest: `Rest days: ${rest.map(label).join(', ')}. ${REST_WHY[r.experience]}`, ...(CARDIO[r.goal] && { cardio: CARDIO[r.goal] }),
    },
  };
}

/** Up to three complete options, the longest that fit the days available. None for a red flag, or when nothing safe fits. */
export function planOptions(request: TrainingIntake, profile: Profile, lib: Library): PlanResult {
  if (profile.limits.redFlags.length) return { options: [], dropped: [], message: `${profile.limits.redFlags.join(', ')}: speak with a doctor first.` };
  if (request.days < 2) return { options: [], dropped: [], message: MESSAGE.days };
  const suited = TEMPLATES.filter((t) => ALLOWED[t.id]!.includes(request.experience));
  const fits = suited.filter((t) => t.days.length <= request.days).sort((a, b) => b.days.length - a.days.length).slice(0, 3);
  if (!fits.length) return { options: [], dropped: [], message: MESSAGE.experience(Math.min(...suited.map((t) => t.days.length))) };
  const built = fits.map((t) => build(t, request, profile, lib));
  const options = built.filter((o): o is PlanOption => 'routines' in o);
  const dropped = built.filter((o): o is { id: string; cause: Cause; reasons: string[] } => 'reasons' in o);
  if (options.length) return { options, dropped };
  const cause = (['limits', 'rules', 'equipment', 'level', 'time'] as Cause[]).find((c) => dropped.some((d) => d.cause === c)) ?? 'limits';
  const message = cause === 'time' ? MESSAGE.time(request.minutes) : MESSAGE[cause === 'rules' ? 'limits' : cause];
  const minimum = cause === 'time' && request.minutes <= 30 ? build(MINIMUM, request, profile, lib, true) : null;
  return { options: minimum && 'routines' in minimum ? [minimum] : [], dropped, message };
}
