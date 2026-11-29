// 3.2 lift-progress — what each lift did in a date window: sessions, top set, new records, next-load hint
import { workingSets, type Day, type SetEntry } from '../../0-core/0.1-data-model';
import { resolveExercise, type Library } from '../../2-training/2.1-exercise-library';
import { progressionHint, type Hint, type Target } from './hint';
import { liftHistory, type LiftSession } from './history';
import { personalRecords, type Records } from './records';

export interface LiftSummary {
  exerciseId: string;
  exercise: string;
  kind: LiftSession['kind'];
  sessions: LiftSession[];            // inside the window, oldest first
  topSet: SetEntry;                   // top set of the latest session in the window
  e1rm: number | null;                // best estimate in the window
  records: Records;                   // only records first set inside the window, judged against all history up to its end
  hint: Hint | null;                  // null when no routine target is known for the lift
  reason: string | null;
}

/** Records dated inside the window; the rest are not news. */
function inWindow(r: Records, from: string): Records {
  const keep = <T extends { date: string }>(x: T | null) => (x && x.date >= from ? x : null);
  return { weight: keep(r.weight), repsAtWeight: r.repsAtWeight.filter((x) => x.date >= from), e1rm: keep(r.e1rm), volume: keep(r.volume) };
}

/** One entry per lift (exact name matches) trained from `from` to `to` inclusive, by name. Days after `to` are never read. */
export function liftSummaries(days: Day[], lib: Library, window: { from: string; to: string }, targetFor?: (exerciseId: string) => Target | undefined): LiftSummary[] {
  const known = days.filter((d) => d.date <= window.to);
  const ids = new Set(known.filter((d) => d.date >= window.from).flatMap((d) => d.training.filter((t) => workingSets(t.sets).length).map((t) => resolveExercise(lib, t.exercise))));
  const out: LiftSummary[] = [];
  for (const id of ids) {
    if (id === null) continue;
    const history = liftHistory(known, lib, id);
    const sessions = history.filter((s) => s.date >= window.from);
    const last = sessions[sessions.length - 1];
    if (!last) continue;
    const target = targetFor?.(id);
    const h = target ? progressionHint(history, target) : null;
    out.push({
      exerciseId: id, exercise: lib.byId.get(id)!.name, kind: last.kind, sessions, topSet: last.top,
      e1rm: Math.max(0, ...sessions.map((s) => s.e1rm ?? 0)) || null,
      records: inWindow(personalRecords(history), window.from), hint: h?.hint ?? null, reason: h?.reason ?? null,
    });
  }
  return out.sort((a, b) => a.exercise.localeCompare(b.exercise));
}
