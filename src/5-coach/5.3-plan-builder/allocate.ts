// 5.3 plan-builder — how many sets each exercise gets: weighted by role, the lead lift first
import type { Group } from '../../2-training/2.1-exercise-library';
import { WEEKLY } from '../5.4-safety-rules';
import { SETS, type Experience, type Need, type Tier } from './templates';

export interface Item {
  slotId: string; exerciseId: string; name: string; group: Group; kind: 'compound' | 'isolation'; tier: Tier;
  timed: boolean; need?: Need; cap?: number; sets: number;
}
const WEIGHT = { lead: 5, main: 5, compound: 2, isolation: 1 };

/**
 * Weekly sets per group: the middle of the range for the experience level (scaled for short sessions), shared by role.
 * The lead lift of a group (its first main compound, else first compound) gets at least 40 % of the week, up to 5 a session;
 * other main lifts next, then other compounds, isolation the rest. Isolation, calves and core are capped lower.
 */
export function allocate(sessions: Item[][], experience: Experience, scale = 1): void {
  const [min, max] = WEEKLY[experience];
  const groups = new Map<Group, Item[]>();
  for (const i of sessions.flat()) groups.set(i.group, [...(groups.get(i.group) ?? []), i]);
  for (const [group, list] of groups) {
    if (group === 'core') { list.forEach((i) => { i.sets = SETS.core; }); continue; }
    const lead = list.find((i) => i.tier === 'main') ?? list.find((i) => i.tier === 'compound');
    const role = (i: Item) => (i === lead ? 'lead' : i.tier);
    const floor = (i: Item) => (role(i) === 'lead' || role(i) === 'main' ? SETS.main : SETS.min);
    const cap = (i: Item) => i.cap ?? (i.tier === 'isolation' ? SETS.isolationMax : SETS.max);
    const sum = () => list.reduce((s, i) => s + i.sets, 0);
    const lo = list.reduce((s, i) => s + floor(i), 0), hi = list.reduce((s, i) => s + cap(i), 0);
    // main lifts first: reach for their cap if the range has room (never past the range's top); short sessions just scale the middle
    const mains = list.reduce((n, i) => n + (role(i) === 'lead' || role(i) === 'main' ? cap(i) : floor(i)), 0);
    const aim = scale < 1 ? ((min + max) / 2) * scale : Math.max((min + max) / 2, mains);
    const total = Math.max(lo, Math.min(hi, scale < 1 ? hi : max, Math.round(aim)));
    const weights = list.reduce((s, i) => s + WEIGHT[role(i)], 0);
    list.forEach((i) => { i.sets = Math.max(floor(i), Math.min(cap(i), Math.floor((total * WEIGHT[role(i)]) / weights))); });
    const byPriority = [...list].sort((a, b) => WEIGHT[role(b)] - WEIGHT[role(a)]);
    const move = (delta: 1 | -1, order: Item[], skip?: Item) => { const i = order.find((x) => x !== skip && (delta > 0 ? x.sets < cap(x) : x.sets > floor(x))); if (i) i.sets += delta; return !!i; };
    while (sum() < total && move(1, byPriority)) { /* fill from the top */ }
    while (sum() > total && move(-1, [...byPriority].reverse())) { /* trim from the bottom */ }
    const want = lead ? Math.min(cap(lead), Math.ceil(0.4 * total)) : 0;
    while (lead && lead.sets < want) { lead.sets++; move(-1, [...byPriority].reverse(), lead); }
  }
}
