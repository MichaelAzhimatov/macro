// 6.11 routine-editor — what the Plan screen shows, as plain text
import type { Library } from '../../2-training/2.1-exercise-library/index';
import type { Routine, RoutineExercise } from '../../2-training/2.2-routines/index';

export const PROGRESSION_RULE = [
  'Hit the top of the rep range on every working set in two sessions in a row → add load.',
  'Same load and not improving → hold.',
  'Two sessions below the range at one weight → drop back.',
];

/** An exercise's name; an id the library does not know is shown as it is, flagged. */
export const exerciseLabel = (lib: Library, id: string) => {
  const e = lib.byId.get(id);
  return { name: e ? e.name : id, known: !!e };
};

const meta = (e: RoutineExercise, known: boolean) =>
  [`${e.sets} × ${e.reps}`, e.load != null ? `${e.load} lb` : '', `rest ${e.restSec} s`, known ? '' : 'not in the library'].filter(Boolean).join(' · ');

export function planView(routines: Routine[], lib: Library) {
  return {
    rows: routines.map((r) => ({
      id: r.id, title: r.name, meta: `${r.exercises.length} ${r.exercises.length === 1 ? 'exercise' : 'exercises'}`,
      lines: r.exercises.map((e) => { const l = exerciseLabel(lib, e.exerciseId); return { text: l.name, meta: meta(e, l.known) }; }),
    })),
    empty: routines.length ? null : 'No routines yet — make one from the Workout page.',
    rule: PROGRESSION_RULE,
  };
}
