// 3.2 lift-progress — one lift's sessions: top set, volume (never silently 0), estimated 1RM
import { workingSets, type Day, type SetEntry } from '../../0-core/0.1-data-model';
import { resolveExercise, type Kind, type Library } from '../../2-training/2.1-exercise-library';

export interface LiftSession {
  date: string;
  kind: Kind;
  sets: SetEntry[];
  top: SetEntry;                 // heaviest then most reps; for assisted lifts the least assistance
  volume: number;
  volumeBasis: 'load' | 'bodyweight' | 'reps' | 'seconds';   // what the volume is made of
  e1rm: number | null;           // Epley, sets of 1 to 12 reps on weighted lifts only
}

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

/** Best set: the heaviest weight, then the most reps. Assistance is the other way round (less is stronger). */
export function topSet(sets: SetEntry[], kind: Kind): SetEntry {
  const sign = kind === 'assisted' ? -1 : 1;
  return [...sets].sort((a, b) => sign * (b[0] - a[0]) || b[1] - a[1])[0]!;
}

/** Volume and what it counts: load, body weight (added or less assistance), seconds, or just reps when a body weight is unknown. */
export function volumeOf(kind: Kind, sets: SetEntry[], bodyLb: number | null): Pick<LiftSession, 'volume' | 'volumeBasis'> {
  const reps = sum(sets.map((s) => s[1]));
  if (kind === 'timed') return { volume: reps, volumeBasis: 'seconds' };
  if (kind === 'weight') return { volume: sum(sets.map(([w, r]) => w * r)), volumeBasis: 'load' };   // a 0-load set moved nothing: 0 volume, never its reps
  if (bodyLb === null || !(bodyLb > 0)) return { volume: reps, volumeBasis: 'reps' };
  const moved = (w: number) => (kind === 'assisted' ? Math.max(0, bodyLb - w) : bodyLb + w);
  return { volume: sum(sets.map(([w, r]) => moved(w) * r)), volumeBasis: 'bodyweight' };
}

export function estimate(kind: Kind, sets: SetEntry[]): number | null {
  const best = Math.max(0, ...sets.filter(([w, r]) => kind === 'weight' && w > 0 && r >= 1 && r <= 12).map(([w, r]) => w * (1 + r / 30)));
  return best > 0 ? Math.round(best * 10) / 10 : null;
}

/** Sessions of one exercise, oldest first. Only exact name matches count; entries on the same day are joined. */
export function liftHistory(days: Day[], lib: Library, exerciseId: string): LiftSession[] {
  const kind = lib.byId.get(exerciseId)?.kind;
  if (!kind) return [];
  const out: LiftSession[] = [];
  for (const d of [...days].sort((a, b) => a.date.localeCompare(b.date))) {
    const sets = workingSets(d.training.filter((t) => resolveExercise(lib, t.exercise) === exerciseId).flatMap((t) => t.sets));   // warm-ups never count
    if (sets.length) out.push({ date: d.date, kind, sets, top: topSet(sets, kind), ...volumeOf(kind, sets, d.weight.lb), e1rm: estimate(kind, sets) });
  }
  return out;
}
