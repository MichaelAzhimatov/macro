// 6.16 plan-screen — what the build-a-plan screen shows and does, as plain data
import { validateRoutines } from '../../2-training/2.2-routines/index';
import type { PlanOption, PlanResult, TrainingIntake, planOptions } from '../../5-coach/5.3-plan-builder/index';
import { WEEK, limitsFromHealth, type Profile, type Schedule, type Weekday } from '../../5-coach/5.4-safety-rules/index';
import type { Plan } from './plan-store';

type Lib = Parameters<typeof planOptions>[2];
type Health = Parameters<typeof limitsFromHealth>[0];
type Joint = Profile['limits']['joints'][number];
export type Answer = 'use' | 'ignore';
/** A joint to confirm, or (`unknown`) an injury with no joint: set it in Health or ignore it. */
export interface JointLine { key: string; text: string; joints: Joint[]; unknown?: true }

export const GOALS = ['lose', 'maintain', 'gain', 'strength', 'fitness'] as const;
export const EQUIPMENT = ['gym', 'home', 'bodyweight'] as const;
export const EXPERIENCE = ['new', 'some', 'years'] as const;
export type Form = { goal: string; days: string; minutes: string; equipment: string; experience: string };

const day = (d: string) => d[0]!.toUpperCase() + d.slice(1);
const daysOf = (s: Schedule, pick: (ids: string[]) => boolean = () => true) => WEEK.filter((d) => s[d]?.length && pick(s[d]!)).map(day).join('/');

/** Joints from Health, one line per entry (a shoulder's two limits together), then injuries with no joint. A red flag gives only the doctor. */
export function limitView(entries: Health, today: string) {
  const l = limitsFromHealth(entries, today);
  if (l.redFlags.length) {
    return { doctor: `${l.redFlags.map((f) => `${f.flag} (from '${f.from}')`).join(', ')}: speak with a doctor first.`, lines: [] as JointLine[] };
  }
  const lines: JointLine[] = [];
  for (const { joint, from } of l.joints) {
    const same = joint === 'shoulder-overhead' && lines.find((x) => x.key === `shoulder|${from}`);
    if (same) same.joints.push(joint);
    else lines.push({ key: `${joint}|${from}`, text: `${joint} — from '${from}'`, joints: [joint] });
  }
  for (const { from } of l.unmatched) lines.push({ key: `?|${from}`, text: `${from}: which joint? — set it in Health`, joints: [], unknown: true });
  return { lines };
}

/** Every line needs a tap (use or ignore; an unknown one is ignored or fixed in Health): none is applied or skipped silently. */
export const ready = (lines: JointLine[], answers: Record<string, Answer>) => lines.every((l) => answers[l.key]);

export const profileFrom = (r: TrainingIntake, lines: JointLine[], answers: Record<string, Answer>): Profile => ({
  experience: r.experience,
  limits: { joints: [...new Set(lines.filter((l) => answers[l.key] === 'use').flatMap((l) => l.joints))], redFlags: [] },
});

const whole = (s: string, lo: number, hi: number) => (/^\d+$/.test(s.trim()) && +s >= lo && +s <= hi ? +s : null);
export function parseIntake(f: Form): { intake?: TrainingIntake; error?: string } {
  const days = whole(f.days, 1, 7), minutes = whole(f.minutes, 10, 180);
  if (days === null) return { error: 'days a week must be a whole number from 1 to 7' };
  if (minutes === null) return { error: 'minutes must be a whole number from 10 to 180' };
  return { intake: { goal: f.goal, days, minutes, equipment: f.equipment, experience: f.experience } as TrainingIntake };
}

const LOW_WHY = /^Below the usual/, SETS_WHY = /^Weekly sets:/;
const isLow = (f: PlanOption['findings'][number]) => f.rule === 'weekly-sets' && / below /.test(f.reason);

/** Warnings in words; low volume is said at most once (a why line, else the first such finding). */
function warnings(o: PlanOption) {
  const low = o.why.some((w) => LOW_WHY.test(w)) ? [] : o.findings.filter(isLow).slice(0, 1);
  return [...o.findings.filter((f) => !isLow(f)), ...low].map((f) => `${f.where}: ${f.reason}${f.fix ? ` — ${f.fix}` : ''}`);
}

function card(o: PlanOption, lib: Lib) {
  const name = (id: string) => lib.byId.get(id)?.name ?? id;
  const note = (id: string) => lib.byId.get(id)?.note;   // e.g. what an inverted row needs
  return {
    id: o.id, title: o.title,
    summary: `${daysOf(o.schedule)} · ${o.restDays} rest days · ~${o.minutes} min`,
    sets: o.why.find((w) => SETS_WHY.test(w)) ?? `Weekly sets: ${Object.entries(o.weeklySets).map(([g, n]) => `${g} ${n}`).join(', ')}.`,
    facts: [o.facts.frequency, o.facts.rest, o.facts.cardio, o.deload].filter((x): x is string => !!x),
    why: o.why.filter((w) => !SETS_WHY.test(w)),
    warnings: warnings(o),
    routines: o.routines.map((r) => ({
      name: r.name, days: daysOf(o.schedule, (ids) => ids.includes(r.id)),
      rows: r.exercises.map((e) => ({ id: e.exerciseId, text: name(e.exerciseId), meta: `${e.sets} × ${e.reps} · rest ${e.restSec} s`, ...(note(e.exerciseId) && { note: note(e.exerciseId)! }) })),
    })),
  };
}
export type OptionCard = ReturnType<typeof card>;

/** The option cards, or the builder's message as is. */
export const optionCards = (r: PlanResult, lib: Lib): { cards: OptionCard[]; message?: string } =>
  ({ cards: r.options.map((o) => card(o, lib)), ...(r.message !== undefined && { message: r.message }) });

type Save = (draft: { name: string; exercises: PlanOption['routines'][number]['exercises'] }) => { error: string | null; id?: string };

/** Check all routines, then save each as new (existing ones stay) and point the schedule at the saved ids. */
export function adoptPlan(o: PlanOption, save: Save, now: string, experience?: Plan['experience']): { plan?: Plan; error?: string } {
  const checked = validateRoutines(o.routines);
  if (checked.errors.length) return { error: checked.errors[0]! };
  const ids = new Map<string, string>(), saved: string[] = [];
  for (const r of o.routines) {
    const s = save({ name: r.name, exercises: r.exercises });
    if (s.error || !s.id) return { error: `${s.error ?? 'not saved'} — saved so far: ${saved.join(', ') || 'none'}` };
    ids.set(r.id, s.id); saved.push(r.name);
  }
  const schedule = Object.fromEntries(Object.entries(o.schedule).map(([d, list]) => [d, list!.map((id) => ids.get(id) ?? id)])) as Partial<Record<Weekday, string[]>>;
  return { plan: { id: 'plan', optionId: o.id, title: o.title, schedule, createdAt: now, ...(experience && { experience }) } };
}

/** The Home Plan card line: title and weekdays, or a nudge to rebuild once one of its routines is gone. */
export function homeLine(p: Plan, routineIds: string[]) {
  const have = new Set(routineIds);
  const stale = Object.values(p.schedule).some((ids) => ids!.some((id) => !have.has(id)));
  return stale ? `${p.title} — changed, rebuild?` : `${p.title} · ${daysOf(p.schedule)}`;
}
