// 3.7 workout-sets — the log flattened to one row per set (the workout_sets table of docs/DATA.md)
import type { Day } from '../../0-core/0.1-data-model';
import { resolveWithVariant, type Kind, type Library } from '../../2-training/2.1-exercise-library';
import { estimate, volumeOf } from '../3.2-lift-progress';

export interface SetRow {
  date: string; exercise_id: string; exercise: string; variant: string | null; kind: Kind; session: string | null;
  set_no: number; load: number; reps: number; volume: number; e1rm: number | null;
}

/**
 * Every set in the log, oldest day first. Only names that resolve exactly to a library exercise become rows (like 3.2);
 * `skipped` counts the logged entries left out for that reason, so a screen can say so.
 */
export function setRows(days: Day[], lib: Library): { rows: SetRow[]; skipped: number } {
  const rows: SetRow[] = [];
  let skipped = 0;
  for (const d of [...days].sort((a, b) => a.date.localeCompare(b.date))) {
    const count = new Map<string, number>();   // sets so far today, per exercise and variant
    for (const t of d.training) {
      if (!t.sets.length) continue;
      const r = resolveWithVariant(lib, t.exercise);
      const info = r?.confidence === 'exact' ? lib.byId.get(r.id) : undefined;
      if (!r || !info) { skipped++; continue; }
      const variant = (t.variant ?? r.variant).trim().toLowerCase() || null;
      const key = `${info.id}|${variant}`;
      for (const set of t.sets) {
        const n = (count.get(key) ?? 0) + 1;
        count.set(key, n);
        rows.push({
          date: d.date, exercise_id: info.id, exercise: info.name, variant, kind: info.kind, session: d.session?.name ?? null,
          set_no: n, load: set[0], reps: set[1], volume: volumeOf(info.kind, [set], d.weight.lb).volume, e1rm: estimate(info.kind, [set]),
        });
      }
    }
  }
  return { rows, skipped };
}
