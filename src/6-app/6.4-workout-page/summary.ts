// 6.4 workout-page — the plain-text summary after Finish: date, routine, duration, working sets, volume, records stated plainly
import type { Day, SetEntry } from '../../0-core/0.1-data-model/index';
import { resolveExercise, type Library } from '../../2-training/2.1-exercise-library/index';
import type { Session, SessionExercise } from '../../2-training/2.3-live-session/index';
import { volumeOf } from '../../3-progress/3.2-lift-progress/index';

export interface WorkoutSummary { date: string; name: string; minutes: number; sets: number; volume: number; records: string[] }

const pad = (n: number) => String(n).padStart(2, '0');
const fmt = (n: number) => Math.round(n).toLocaleString('en-US');
const working = (e: SessionExercise) => e.sets.filter((s) => s.done && s.t !== 'w');

/** How a record is measured, by kind: weight lifts by weight × reps, bodyweight by reps, timed by seconds. Assisted lifts have none. */
type Measure = 'weight' | 'reps' | 'seconds' | null;
const measure = (e: SessionExercise, lib: Library): Measure => {
  const kind = lib.byId.get(e.exerciseId)?.kind;
  if (e.assisted || kind === 'assisted') return null;
  return kind === 'timed' ? 'seconds' : e.bodyweight || kind === 'bodyweight' ? 'reps' : 'weight';
};

/** The best new record of one exercise against all earlier sets of it, or "first time" when it has none. Never a record on a first go. */
function record(e: SessionExercise, m: Measure, prior: SetEntry[]): string | null {
  const sets = working(e);
  if (!m || !sets.length) return null;
  if (!prior.length) return `${e.name}: first time.`;
  if (m !== 'weight') {
    const best = Math.max(...sets.map((s) => s.reps));
    if (best <= Math.max(...prior.map(([, r]) => r))) return null;
    return m === 'reps' ? `${e.name}: ${best} reps, most so far.` : `${e.name}: ${best} s, longest so far.`;
  }
  const beats = sets.filter((s) => !prior.some(([w, r]) => w >= s.weight && r >= s.reps));
  const top = beats.sort((a, b) => b.weight - a.weight || b.reps - a.reps)[0];
  return top ? `${e.name}: ${top.weight} × ${top.reps}, best so far.` : null;
}

const pairs = (e: SessionExercise): SetEntry[] => working(e).map((x) => [x.weight, x.reps]);
/** Lifted load (3.2's volumeOf on weighted lifts); assisted, bodyweight and timed lifts add none. */
const lifted = (e: SessionExercise, lib: Library) => {
  const v = volumeOf(lib.byId.get(e.exerciseId)?.kind ?? 'weight', pairs(e), null);
  return v.volumeBasis === 'load' && !e.assisted && !e.bodyweight ? v.volume : 0;
};

/** History is matched through the library, so a set logged as "squat" counts for Barbell Squat. */
export function workoutSummary(s: Session, priorDays: Day[], lib: Library, end: Date): WorkoutSummary {
  const prior = (e: SessionExercise) => priorDays.flatMap((d) => d.training ?? []).filter((x) => resolveExercise(lib, x.exercise) === e.exerciseId).flatMap((x) => x.sets);
  const sets = s.exercises.flatMap(working);
  return {
    date: `${end.getFullYear()}-${pad(end.getMonth() + 1)}-${pad(end.getDate())}`, name: s.name,
    minutes: Math.max(0, Math.round((end.getTime() - new Date(s.startedAt).getTime()) / 60_000)),
    sets: sets.length, volume: s.exercises.reduce((v, e) => v + lifted(e, lib), 0),
    records: s.exercises.flatMap((e) => { const r = record(e, measure(e, lib), prior(e)); return r ? [r] : []; }),
  };
}

export const summaryText = (w: WorkoutSummary) => [
  `Workout — ${w.date}`, `${w.name} · ${w.minutes} min`, `${w.sets} working ${w.sets === 1 ? 'set' : 'sets'} · ${fmt(w.volume)} lb lifted on weighted lifts (warm-ups not counted)`, ...w.records,
].join('\n');
