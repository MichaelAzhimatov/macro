// 5.3 plan-builder — the "why" lines, generated from what the plan actually contains so they are always true
import type { Group } from '../../2-training/2.1-exercise-library';
import type { Schedule } from '../5.4-safety-rules';
import { WEEK, WEEKLY } from '../5.4-safety-rules';
import type { Item } from './allocate';
import { PURPOSE, REPS, REPS_NEW, TIER_LABEL, type Experience, type Goal, type Tier } from './templates';

const label = (d: string) => d[0]!.toUpperCase() + d.slice(1);
const MAIN_GROUPS: Group[] = ['chest', 'back', 'legs', 'shoulders'];

/** Which days, how often each main muscle is trained, and where the heavy lower-body lifts are (and that they are apart). */
export function describePlan(schedule: Schedule, sessions: { name: string; items: Item[] }[], days: string[]): string[] {
  const freq = MAIN_GROUPS.map((g) => ({ g, n: sessions.filter((s) => s.items.some((i) => i.group === g)).length })).filter((x) => x.n > 0);
  const lines = [`${sessions.length} sessions a week: ${days.map(label).join(', ')}.`];
  const names = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}` : xs[0]!);
  if (freq.length && freq.every((x) => x.n === freq[0]!.n)) lines.push(`${label(names(freq.map((x) => x.g)))} ${freq.length > 1 ? 'are each' : 'is'} trained ${freq[0]!.n} times a week.`);
  else if (freq.length) lines.push(`Times a week: ${freq.map((x) => `${x.g} ${x.n}`).join(', ')}.`);
  const heavy = days.filter((_, n) => sessions[n]!.items.some((i) => i.tier === 'main' && i.need === 'lower'));
  const idx = heavy.map((d) => WEEK.indexOf(d as never));
  const apart = idx.every((x) => idx.every((y) => x === y || (Math.abs(x - y) % 7 !== 1 && Math.abs(x - y) % 7 !== 6)));
  if (heavy.length) lines.push(`The heavy lower-body lifts are on ${heavy.map(label).join(' and ')}${heavy.length > 1 && apart ? ', never on back-to-back days' : ''}.`);
  return lines;
}

/** The reps actually used, by tier, and what they are for. */
export function repsLine(goal: Goal, experience: Experience, sessions: { items: Item[] }[]): string {
  const table = experience === 'new' ? REPS_NEW : REPS[goal];
  const tiers = (['main', 'compound', 'isolation'] as Tier[]).filter((t) => sessions.some((s) => s.items.some((i) => i.tier === t && !i.timed)));
  const merged = new Map<string, string[]>();
  for (const t of tiers) merged.set(table[t], [...(merged.get(table[t]) ?? []), TIER_LABEL[t]]);
  return `Reps: ${[...merged].map(([reps, names]) => `${reps.replace('-', '–')} on ${names.join(' and ')}`).join(', ')} — ${PURPOSE[goal]}.`;
}

/** Weekly sets, and a "below the usual range" note only for groups that really are below it. */
export function weeklyLine(weekly: Partial<Record<Group, number>>, experience: Experience, cause: string): string[] {
  const [min, max] = WEEKLY[experience];
  const below = (['chest', 'back', 'legs', 'shoulders', 'arms'] as Group[]).filter((g) => weekly[g] !== undefined && weekly[g]! < min);
  const lines = [`Weekly sets: ${Object.entries(weekly).map(([g, n]) => `${g} ${n}`).join(', ')}.`];
  if (below.length) lines.push(`Below the usual ${min}–${max} weekly sets for ${below.join(', ')}${cause}.`);
  return lines;
}
