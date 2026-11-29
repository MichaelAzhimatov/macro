// 5.3 plan-builder — how many sets each exercise gets: one weighted share per group, then caps
import type { Group } from '../../2-training/2.1-exercise-library';
import { WEEKLY } from '../5.4-safety-rules';
import { SETS, type Experience, type Need, type Tier } from './templates';

export interface Item {
  slotId: string; exerciseId: string; name: string; group: Group; muscles: Group[]; kind: 'compound' | 'isolation'; tier: Tier;
  timed: boolean; need?: Need; cap?: number; sets: number;
}
const sumOf = (xs: Item[]) => xs.reduce((n, i) => n + i.sets, 0);

/**
 * Weekly sets per group: the middle of the range (a main lift's cap if the range has room; scaled down for short sessions),
 * shared by role: the lead lift (the group's first main compound, else first compound) is weighted so it gets about 40 %.
 * Each exercise is held to 5 a session (isolation 4, calves and core 3), and an isolation exercise never outweighs
 * the biggest compound that works the same muscles over the week (else the plan's biggest compound).
 */
export function allocate(sessions: Item[][], experience: Experience, scale = 1): void {
  const [min, max] = WEEKLY[experience];
  const groups = new Map<Group, Item[]>();
  for (const i of sessions.flat()) groups.set(i.group, [...(groups.get(i.group) ?? []), i]);
  for (const [group, list] of groups) {
    if (group === 'core') { list.forEach((i) => { i.sets = SETS.core; }); continue; }
    const lead = list.find((i) => i.tier === 'main') ?? list.find((i) => i.tier === 'compound');
    const w = (i: Item) => (i === lead ? 8 : { main: 5, compound: 2, isolation: 1 }[i.tier]);
    const lo = (i: Item) => (i === lead || i.tier === 'main' ? SETS.main : SETS.min);
    const hi = (i: Item) => i.cap ?? (i.tier === 'isolation' ? SETS.isolationMax : SETS.max);
    const aim = scale < 1 ? ((min + max) / 2) * scale : Math.max((min + max) / 2, list.reduce((n, i) => n + (w(i) >= 5 ? hi(i) : lo(i)), 0));
    const total = Math.max(list.reduce((n, i) => n + lo(i), 0), Math.min(list.reduce((n, i) => n + hi(i), 0), scale < 1 ? Infinity : max, Math.round(aim)));
    const wsum = list.reduce((n, i) => n + w(i), 0);
    list.forEach((i) => { i.sets = Math.max(lo(i), Math.min(hi(i), Math.floor((total * w(i)) / wsum))); });
    const order = [...list].sort((a, b) => w(b) - w(a));
    for (const [d, seq] of [[1, order], [-1, [...order].reverse()]] as const) {
      while ((total - sumOf(list)) * d > 0) { const i = seq.find((x) => (d > 0 ? x.sets < hi(x) : x.sets > lo(x))); if (!i) break; i.sets += d; }
    }
  }
  const all = sessions.flat(), weekly = (id: string) => sumOf(all.filter((i) => i.exerciseId === id));
  const compounds = all.filter((i) => i.kind === 'compound');
  for (const id of new Set(all.filter((i) => i.tier === 'isolation' && i.group !== 'core').map((i) => i.exerciseId))) {
    const uses = all.filter((i) => i.exerciseId === id);
    const sharing = compounds.filter((c) => c.muscles.some((m) => uses[0]!.muscles.includes(m)));
    const limit = Math.max(0, ...(sharing.length ? sharing : compounds).map((c) => weekly(c.exerciseId)));
    if (sumOf(uses) > limit) uses.forEach((i, k) => { i.sets = Math.max(1, Math.floor(limit / uses.length)) + (k < limit % uses.length ? 1 : 0); });
  }
}
