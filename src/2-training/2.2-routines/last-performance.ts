// 2.2 routines — the most recent logged sets of an exercise, read from the day log by name or alias
import { workingSets, type Day, type SetEntry } from '../../0-core/0.1-data-model';
import { resolveExercise, resolveWithVariant, type Library } from '../2.1-exercise-library';

/** Newest day (later entry wins within a day) that logged `exerciseId` with at least one set; null if never. */
export function lastPerformance(days: Day[], lib: Library, exerciseId: string): { date: string; sets: SetEntry[] } | null {
  for (const d of [...days].sort((a, b) => b.date.localeCompare(a.date))) {
    const hit = [...d.training].reverse().find((t) => workingSets(t.sets).length > 0 && resolveExercise(lib, t.exercise) === exerciseId);
    if (hit) return { date: d.date, sets: workingSets(hit.sets) };   // warm-ups are not what you lifted
  }
  return null;
}

/** Logged names with no exact match in the library (case-insensitive, once each, sorted), so the app can offer to add them. */
export function unresolvedNames(days: Day[], lib: Library): string[] {
  const seen = new Map<string, string>();
  for (const d of days) {
    for (const t of d.training) {
      if (resolveExercise(lib, t.exercise) === null && !seen.has(t.exercise.trim().toLowerCase())) seen.set(t.exercise.trim().toLowerCase(), t.exercise.trim());
    }
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b));
}

/** Names with no exact match, each with the library's best suggestion (if any) for the user to confirm once. */
export function unresolvedOrSuggested(days: Day[], lib: Library): { name: string; suggestion?: { id: string; name: string; variant: string } }[] {
  return unresolvedNames(days, lib).map((name) => {
    const s = resolveWithVariant(lib, name);
    return s ? { name, suggestion: { id: s.id, name: lib.byId.get(s.id)!.name, variant: s.variant } } : { name };
  });
}

