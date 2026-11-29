// 5.3 plan-builder — the "why" lines, generated from what the plan actually contains so they are always true
import type { Group } from '../../2-training/2.1-exercise-library';
import { WEEKLY, nextDay, type Weekday } from '../5.4-safety-rules';
import type { Item } from './allocate';
import { PURPOSE, REPS, REPS_NEW, TIER_LABEL, type Experience, type Goal, type Tier } from './templates';

const label = (d: string) => d[0]!.toUpperCase() + d.slice(1);
const list = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}` : xs[0]!);

/** The days, how often each main muscle group is trained, and where the heavy lower-body lifts are (and that they are apart). */
export function describePlan(sessions: { items: Item[] }[], days: Weekday[]): string[] {
  const freq = (['chest', 'back', 'legs', 'shoulders'] as Group[]).map((g) => ({ g, n: sessions.filter((s) => s.items.some((i) => i.group === g)).length })).filter((x) => x.n > 0);
  const lines = [`${sessions.length} sessions a week: ${days.map(label).join(', ')}.`];
  if (freq.length && freq.every((x) => x.n === freq[0]!.n)) lines.push(`${label(list(freq.map((x) => x.g)))} ${freq.length > 1 ? 'are each' : 'is'} trained ${freq[0]!.n} times a week.`);
  else if (freq.length) lines.push(`Times a week: ${freq.map((x) => `${x.g} ${x.n}`).join(', ')}.`);
  const heavy = days.filter((_, n) => sessions[n]!.items.some((i) => i.tier === 'main' && i.need === 'lower'));
  if (heavy.length) lines.push(`The heavy lower-body lifts are on ${list(heavy.map(label))}${heavy.length >= 2 && !heavy.some((d) => heavy.includes(nextDay(d))) ? ', never on back-to-back days' : ''}.`);
  return lines;
}

/** The reps actually used, by tier, and what they are for. */
export function repsLine(goal: Goal, experience: Experience, sessions: { items: Item[] }[]): string {
  const table = experience === 'new' ? REPS_NEW : REPS[goal] ?? REPS.default!;
  const merged = new Map<string, string[]>();
  for (const t of ['main', 'compound', 'isolation'] as Tier[]) {
    if (sessions.some((s) => s.items.some((i) => i.tier === t && !i.timed))) merged.set(table[t], [...(merged.get(table[t]) ?? []), TIER_LABEL[t]]);
  }
  return `Reps: ${[...merged].map(([reps, names]) => `${reps.replace('-', '–')} on ${names.join(' and ')}`).join(', ')} — ${PURPOSE[goal]}.`;
}

/** Weekly sets, and for each group really below the usual range, its own reason. */
export function weeklyLine(weekly: Partial<Record<Group, number>>, experience: Experience, reason: (g: Group) => string): string[] {
  const [min, max] = WEEKLY[experience];
  const below = (['chest', 'back', 'legs', 'shoulders', 'arms'] as Group[]).filter((g) => weekly[g] !== undefined && weekly[g]! < min);
  return [`Weekly sets: ${Object.entries(weekly).map(([g, n]) => `${g} ${n}`).join(', ')}.`, ...(below.length ? [`Below the usual ${min}–${max} weekly sets for ${below.map((g) => `${g} (${reason(g)})`).join(', ')}.`] : [])];
}
