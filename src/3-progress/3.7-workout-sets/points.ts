// 3.7 workout-sets — one point per exercise and date, drawn from its rows
import type { SetEntry } from '../../0-core/0.1-data-model';
import type { Kind } from '../../2-training/2.1-exercise-library';
import { topSet } from '../3.2-lift-progress';
import type { Basis, SetRow } from './types';

export type Metric = 'load' | 'reps' | 'e1rm' | 'volume';
export interface SessionPoint {
  date: string; kind: Kind; basis: Basis; topLoad: number; topReps: number; totalReps: number; volume: number; e1rm: number | null; sets: SetEntry[];
}

/** Oldest first. `variant` null is the plain lift: a variant (tempo, paused...) is its own history. Assisted: the top set is the least assistance. */
export function sessionPoints(rows: SetRow[], exerciseId: string, variant: string | null = null): SessionPoint[] {
  const byDate = new Map<string, SetRow[]>();
  for (const r of rows) if (r.exercise_id === exerciseId && r.variant === variant) byDate.set(r.date, [...(byDate.get(r.date) ?? []), r]);
  return [...byDate].sort(([a], [b]) => a.localeCompare(b)).map(([date, rs]) => {
    const sets = [...rs].sort((a, b) => a.set_no - b.set_no).map((r): SetEntry => [r.load, r.reps]);
    const kind = rs[0]!.kind;
    const top = topSet(sets, kind);
    const e1rms = rs.map((r) => r.e1rm).filter((x): x is number => x !== null);
    return {
      date, kind, basis: rs[0]!.basis, topLoad: top[0], topReps: top[1], totalReps: rs.reduce((a, r) => a + r.reps, 0),
      volume: rs.reduce((a, r) => a + r.volume, 0), e1rm: e1rms.length ? Math.max(...e1rms) : null, sets,
    };
  });
}

/** The number a chart plots for a point; null when it has none (e1RM on a pull-up). Bodyweight lifts plot total reps. */
export function valueOf(p: SessionPoint, metric: Metric): number | null {
  if (metric === 'load') return p.topLoad;
  if (metric === 'reps') return p.kind === 'bodyweight' ? p.totalReps : p.topReps;
  return metric === 'e1rm' ? p.e1rm : p.volume;
}
