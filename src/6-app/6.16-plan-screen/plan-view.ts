// 6.16 plan-screen — what the build-a-plan screen shows and does, as plain data
import { validateRoutines } from '../../2-training/2.2-routines/index';
import type { PlanOption, PlanResult, TrainingIntake, planOptions } from '../../5-coach/5.3-plan-builder/index';
import { WEEK, limitsFromHealth, type Profile, type Schedule, type Weekday } from '../../5-coach/5.4-safety-rules/index';
import type { Plan } from './plan-store';

type Lib = Parameters<typeof planOptions>[2];
type Health = Parameters<typeof limitsFromHealth>[0];
type Joint = Profile['limits']['joints'][number];
export type Answer = 'use' | 'ignore';
export interface JointLine { key: string; text: string; joints: Joint[] }

export const GOALS = ['lose', 'maintain', 'gain', 'strength', 'fitness'] as const;
export const EQUIPMENT = ['gym', 'home', 'bodyweight'] as const;
export const EXPERIENCE = ['new', 'some', 'years'] as const;
export type Form = { goal: string; days: string; minutes: string; equipment: string; experience: string };

const day = (d: string) => d[0]!.toUpperCase() + d.slice(1);
const daysOf = (s: Schedule, pick: (ids: string[]) => boolean = () => true) => WEEK.filter((d) => s[d]?.length && pick(s[d]!)).map(day).join('/');

/** Joints from Health, one line per entry (a shoulder's two limits together), to confirm one by one. A red flag gives only the doctor. */
export function limitView(entries: Health, today: string) {
  const l = limitsFromHealth(entries, today);
  const unmatched = l.unmatched.map((u) => `${u.from}: which joint? — set it in Health`);
  if (l.redFlags.length) {
    return { doctor: `${l.redFlags.map((f) => `${f.flag} (from '${f.from}')`).join(', ')}: speak with a doctor first.`, lines: [] as JointLine[], unmatched: [] as string[] };
  }
  const lines: JointLine[] = [];
  for (const { joint, from } of l.joints) {
    const same = joint === 'shoulder-overhead' && lines.find((x) => x.key === `shoulder|${from}`);
    if (same) same.joints.push(joint);
    else lines.push({ key: `${joint}|${from}`, text: `${joint} — from '${from}'`, joints: [joint] });
  }
  return { lines, unmatched };
}

/** Every detected joint needs a tap, use or ignore: none is applied or skipped silently. */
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

function card(o: PlanOption, lib: Lib) {
  const name = (id: string) => lib.byId.get(id)?.name ?? id;
  return {
    id: o.id, title: o.title,
    summary: `${daysOf(o.schedule)} · ${o.restDays} rest days · ~${o.minutes} min`,
    sets: `Weekly sets: ${Object.entries(o.weeklySets).map(([g, n]) => `${g} ${n}`).join(', ')}`,
    facts: [o.facts.frequency, o.facts.rest, o.facts.cardio, o.deload].filter((x): x is string => !!x),
    why: o.why,
    warnings: o.findings.map((f) => `${f.where}: ${f.reason}${f.fix ? ` — ${f.fix}` : ''}`),
    routines: o.routines.map((r) => ({
      name: r.name, days: daysOf(o.schedule, (ids) => ids.includes(r.id)),
      rows: r.exercises.map((e) => ({ text: name(e.exerciseId), meta: `${e.sets} × ${e.reps} · rest ${e.restSec} s` })),
    })),
  };
}
export type OptionCard = ReturnType<typeof card>;

/** The option cards, or the builder's message as is. */
export const optionCards = (r: PlanResult, lib: Lib): { cards: OptionCard[]; message?: string } =>
  ({ cards: r.options.map((o) => card(o, lib)), ...(r.message !== undefined && { message: r.message }) });

type Save = (draft: { name: string; exercises: PlanOption['routines'][number]['exercises'] }) => { error: string | null; id?: string };

/** Check all routines, then save each as new (existing ones stay) and point the schedule at the saved ids. */
export function adoptPlan(o: PlanOption, save: Save, now: string): { plan?: Plan; error?: string } {
  const checked = validateRoutines(o.routines);
  if (checked.errors.length) return { error: checked.errors[0]! };
  const ids = new Map<string, string>(), saved: string[] = [];
  for (const r of o.routines) {
    const s = save({ name: r.name, exercises: r.exercises });
    if (s.error || !s.id) return { error: `${s.error ?? 'not saved'} — saved so far: ${saved.join(', ') || 'none'}` };
    ids.set(r.id, s.id); saved.push(r.name);
  }
  const schedule = Object.fromEntries(Object.entries(o.schedule).map(([d, list]) => [d, list!.map((id) => ids.get(id) ?? id)])) as Partial<Record<Weekday, string[]>>;
  return { plan: { id: 'plan', optionId: o.id, title: o.title, schedule, createdAt: now } };
}

/** The Home Plan card line: title and weekdays. */
export const homeLine = (p: Plan) => `${p.title} · ${daysOf(p.schedule)}`;
