// 3.7 workout-sets — the ONLY adapter from days to rows; storage v2 replaces this file with a read of the workout_sets table
import { workingSets, type Day } from '../../0-core/0.1-data-model';
import { resolveWithVariant, type Library } from '../../2-training/2.1-exercise-library';
import { estimate, volumeOf } from '../3.2-lift-progress';
import type { Basis, SetRow } from './types';

const BASIS: Record<string, Basis> = { load: 'lb', bodyweight: 'lb', reps: 'reps', seconds: 'seconds' };

/** The latest weigh-in on or before `date`; none before it: the earliest after; none at all: null. */
function bodyWeightOn(date: string, weighIns: { date: string; lb: number }[]): number | null {
  const before = weighIns.filter((w) => w.date <= date).pop();
  return (before ?? weighIns[0])?.lb ?? null;
}

/**
 * Every set in the log, oldest day first. Only names that resolve exactly to a library exercise become rows (like 3.2);
 * Bodyweight and assisted volume uses the body weight from the nearest weigh-in (see above), so one log gives one lb series.
 * `skipped` counts the logged entries left out for that reason, so a screen can say so.
 */
export function setRows(days: Day[], lib: Library): { rows: SetRow[]; skipped: number } {
  const rows: SetRow[] = [];
  let skipped = 0;
  const sorted = [...days].sort((a, b) => a.date.localeCompare(b.date));
  const weighIns = sorted.filter((d) => d.weight.lb !== null && d.weight.lb > 0).map((d) => ({ date: d.date, lb: d.weight.lb! }));
  for (const d of sorted) {
    const body = bodyWeightOn(d.date, weighIns);
    const count = new Map<string, number>();   // sets so far today, per exercise and variant
    for (const t of d.training) {
      const work = workingSets(t.sets);   // warm-ups are not rows
      if (!work.length) continue;
      const r = resolveWithVariant(lib, t.exercise);
      const info = r?.confidence === 'exact' ? lib.byId.get(r.id) : undefined;
      if (!r || !info) { skipped++; continue; }
      const variant = (t.variant ?? r.variant).trim().toLowerCase() || null;
      const key = `${info.id}|${variant}`;
      for (const set of work) {
        const n = (count.get(key) ?? 0) + 1;
        count.set(key, n);
        const v = volumeOf(info.kind, [set], body);
        rows.push({
          date: d.date, exercise_id: info.id, exercise: info.name, variant, kind: info.kind, session: d.session?.name ?? null,
          set_no: n, load: set[0], reps: set[1], volume: v.volume, basis: BASIS[v.volumeBasis]!, e1rm: estimate(info.kind, [set]),
        });
      }
    }
  }
  return { rows, skipped };
}
