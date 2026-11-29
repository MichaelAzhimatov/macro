// 5.3 plan-builder — builds the plan options: pick exercises, spread sets, make routines, check with 5.4
import type { Group, Library } from '../../2-training/2.1-exercise-library';
import type { Routine } from '../../2-training/2.2-routines';
import { WEEK, WEEKLY, checkPlan, type Finding, type Profile, type Schedule } from '../5.4-safety-rules';
import { pick } from './pick';
import { ALLOWED, CARDIO, DELOAD, FREQUENCY, REPS, REPS_NEW, REPS_TIMED, REPS_WHY, REST, REST_WHY, SETS, SLOTS, TEMPLATES, WARMUP_MIN, WORK_SEC, type Equipment, type Experience, type Goal, type Template } from './templates';

export interface TrainingIntake { goal: Goal; days: number; minutes: number; equipment: Equipment; experience: Experience }
export interface PlanOption {
  id: string; title: string; days: number; schedule: Schedule; routines: Routine[];
  weeklySets: Partial<Record<Group, number>>; restDays: number; minutes: number; deload: string; why: string[];
  facts: { frequency: string; rest: string; cardio?: string };
  findings: Finding[];   // warnings left over; an option never has blocks
}
export interface PlanResult { options: PlanOption[]; message?: string; dropped: { id: string; reasons: string[] }[] }

interface Item { slotId: string; exerciseId: string; name: string; kind: 'compound' | 'isolation'; group: Group; timed: boolean; sets: number }
const label = (d: string) => d[0]!.toUpperCase() + d.slice(1);
const restSec = (r: TrainingIntake, i: Item) => REST[r.goal][i.kind];
const minutesOf = (r: TrainingIntake, items: Item[]) => Math.round(WARMUP_MIN + items.reduce((m, i) => m + (i.sets * (WORK_SEC + restSec(r, i))) / 60, 0));

/** Weekly sets per group: the middle of the range for the experience level, spread over that group's slots, compounds first. */
function allocate(items: Item[][], experience: Experience, scale = 1): void {
  const [min, max] = WEEKLY[experience];
  const groups = new Map<Group, Item[]>();
  for (const i of items.flat()) groups.set(i.group, [...(groups.get(i.group) ?? []), i]);
  for (const [g, list] of groups) {
    if (g === 'core') { list.forEach((i) => { i.sets = SETS.core; }); continue; }
    const n = list.length, total = Math.max(SETS.min * n, Math.min(SETS.max * n, Math.round(((min + max) / 2) * scale)));
    [...list].sort((a, b) => Number(b.kind === 'compound') - Number(a.kind === 'compound')).forEach((i, k) => { i.sets = Math.floor(total / n) + (k < total % n ? 1 : 0); });
  }
}

function option(t: Template, r: TrainingIntake, profile: Profile, lib: Library): PlanOption | { id: string; reasons: string[] } {
  const ctx = { lib, experience: r.experience, equipment: r.equipment, limits: profile.limits.joints, used: new Set<string>() };
  const why: string[] = [t.why, REPS_WHY[r.goal]];
  if (r.experience === 'new') why.push('Starts with machines and simpler lifts; heavier barbell lifts come later.');
  let trimmed = false;
  const sessions = t.sessions.map((s) => {
    const items: Item[] = [];
    for (const id of s.slots) {
      const slot = SLOTS[id]!, { exercise, avoided } = pick(slot, ctx);
      if (!exercise) { why.push(`No safe ${slot.label} for your limits, so it is left out of ${s.name}.`); continue; }
      if (avoided) why.push(`${s.name}: ${exercise.name} instead of ${avoided.name}, to protect your ${avoided.joints!.filter((j) => ctx.limits.includes(j)).join(', ')}.`);
      items.push({ slotId: id, exerciseId: exercise.id, name: exercise.name, kind: slot.kind, group: slot.group, timed: exercise.kind === 'timed', sets: 3 });
    }
    return { name: s.name, items };
  });
  // too long for the minutes asked: fewer sets first, then drop the last isolation slot of the longest session, and again
  let scale = 1;
  const fits = () => [1, 0.9, 0.8, 0.7, 0.6, 0.5].some((k) => { scale = k; allocate(sessions.map((s) => s.items), r.experience, k); return sessions.every((s) => minutesOf(r, s.items) <= r.minutes); });
  while (!fits()) {
    const long = sessions.filter((s) => s.items.some((i) => i.kind === 'isolation')).sort((x, y) => minutesOf(r, y.items) - minutesOf(r, x.items))[0];
    if (!long) break;
    long.items.splice(long.items.map((i) => i.kind).lastIndexOf('isolation'), 1);
    trimmed = true;
  }
  const routines: Routine[] = sessions.map((s, n) => ({ id: `${t.id}-${n + 1}`, name: s.name, exercises: s.items.map((i) => ({
    exerciseId: i.exerciseId, sets: i.sets, restSec: restSec(r, i),
    reps: i.timed ? REPS_TIMED : (r.experience === 'new' ? REPS_NEW : REPS[r.goal])[i.kind],
  })) }));
  const schedule: Schedule = Object.fromEntries(t.days.map((d, n) => [d, [routines[n]!.id]]));
  const minutes = Math.max(...sessions.map((s) => minutesOf(r, s.items)));
  const weeklySets: Partial<Record<Group, number>> = {};
  for (const i of sessions.flatMap((s) => s.items)) weeklySets[i.group] = (weeklySets[i.group] ?? 0) + i.sets;
  if (scale < 1) why.push(`To fit ${r.minutes} minutes, the sets are below the usual range for your level.`);
  if (trimmed) why.push(`To fit ${r.minutes} minutes, some isolation work is left out.`);
  if (minutes > r.minutes) why.push(`About ${minutes} minutes a session, longer than the ${r.minutes} you have.`);
  why.push(`Weekly sets: ${Object.entries(weeklySets).map(([g, n]) => `${g} ${n}`).join(', ')}.`);
  const findings = checkPlan(routines, schedule, profile, lib);
  if (findings.some((f) => f.severity === 'block')) return { id: t.id, reasons: findings.filter((f) => f.severity === 'block').map((f) => f.reason) };
  const rest = WEEK.filter((d) => !schedule[d]);
  const f = FREQUENCY[r.goal];
  return {
    id: t.id, title: `${t.days.length}-day ${t.name}`, days: t.days.length, schedule, routines, weeklySets, restDays: rest.length, minutes,
    deload: DELOAD[r.experience].text, why,
    facts: {
      frequency: `At least ${f.min} days a week to make progress at ${f.goal}; ${f.sweet[r.experience]} is the sweet spot for you.${t.days.length < f.min ? ' This plan is below that.' : ''}`,
      rest: `Rest days: ${rest.map(label).join(', ')}. ${REST_WHY[r.experience]}`, ...(CARDIO[r.goal] && { cardio: CARDIO[r.goal] }),
    },
    findings,
  };
}

/** Up to three complete options, the longest that fit the days available. None for a red flag, with the doctor message. */
export function planOptions(request: TrainingIntake, profile: Profile, lib: Library): PlanResult {
  if (profile.limits.redFlags.length) return { options: [], dropped: [], message: `${profile.limits.redFlags.join(', ')}: speak with a doctor first.` };
  const fits = TEMPLATES.filter((t) => t.days.length <= request.days && ALLOWED[t.id]!.includes(request.experience)).sort((a, b) => b.days.length - a.days.length).slice(0, 3);
  const built = fits.map((t) => option(t, request, profile, lib));
  const options = built.filter((o): o is PlanOption => 'routines' in o);
  const dropped = built.filter((o): o is { id: string; reasons: string[] } => 'reasons' in o);
  const message = options.length ? undefined : 'No plan could be built that is safe for your limits and days. Speak with a doctor or physio about what you can do.';
  return { options, dropped, ...(message && { message }) };
}
