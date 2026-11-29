// 6.4 workout-page — what each Workout screen shows, as plain text and numbers
import type { Day } from '../../0-core/0.1-data-model/index';
import { liftHistory, progressionHint } from '../../3-progress/3.2-lift-progress/index';
import { searchExercises, type Library } from '../../2-training/2.1-exercise-library/index';
import type { Routine } from '../../2-training/2.2-routines/index';
import type { Session, SessionExercise, SessionSet } from '../../2-training/2.3-live-session/index';

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
const daysBefore = (iso: string, n: number) => new Date(Date.parse(iso + 'T00:00:00Z') - n * 86_400_000).toISOString().slice(0, 10);
const names = (day: Day) => (day.session?.name ?? '').split(' + ');   // a day with two workouts has "A + B"

/** The cover: saved routines (with last-done date), the last workout, and sessions in the last 7 days. */
export function coverView(routines: Routine[], days: Day[], today: string) {
  const done = days.filter((d) => d.session && d.date <= today).sort((a, b) => b.date.localeCompare(a.date));
  const last = done[0];
  return {
    routines: routines.map((r) => {
      const when = done.find((d) => names(d).includes(r.name))?.date;
      return { id: r.id, title: r.name, meta: `${plural(r.exercises.length, 'exercise')} · ${when ? `last done ${when}` : 'never done'}` };
    }),
    empty: routines.length ? null : 'No saved workouts yet — start a new one.',
    last: last?.session ? `${last.session.name} · ${last.date}` : 'No workouts yet',
    thisWeek: done.filter((d) => d.date > daysBefore(today, 7)).length,
  };
}

/** Routine rows: exercise name, then "3 × 8-12 · 100 lb" (bodyweight when there is no load). */
export const routineView = (r: Routine, lib: Library) =>
  r.exercises.map((e) => ({
    text: lib.byId.get(e.exerciseId)?.name ?? e.exerciseId,
    meta: `${e.sets} × ${e.reps} · ${e.load ? `${e.load} lb` : 'bodyweight'}`,
  }));

/** "Set 1 · 145 lb × 10 · ✓" (bodyweight sets show reps, plus any added load as "+25 lb"). */
export const setLine = (s: SessionSet, j: number, bodyweight: boolean): string => {
  const load = bodyweight ? (s.weight ? `+${s.weight} lb × ${s.reps}` : `${s.reps} reps`) : `${s.weight} lb × ${s.reps}`;
  return `Set ${j + 1} · ${load}${s.done ? ' · ✓' : ''}`;
};

/** "Warm-up", or "Set n" / "Drop n" / "Failure n" counting non-warm-up rows (warm-ups take no number). */
const NAME = { w: 'Warm-up', d: 'Drop', f: 'Failure' } as const;
export const setLabel = (sets: SessionSet[], j: number): string => {
  const t = sets[j]?.t;
  return t === 'w' ? NAME.w : `${t ? NAME[t] : 'Set'} ${sets.slice(0, j).filter((r) => r.t !== 'w').length + 1}`;
};

/** The next-load hint for the first working set: "Add load — Last two sessions: …". Null until two sessions are logged (nothing to say yet), or for timed lifts. */
export function hintLine(days: Day[], lib: Library, e: SessionExercise): string | null {
  const history = liftHistory(days, lib, e.exerciseId);
  if (history.length < 2) return null;
  const { hint, reason } = progressionHint(history, { sets: e.target.sets, reps: e.target.reps });
  return `Next: ${hint} — ${reason}`;
}

/** What the exercise needs, from the library (e.g. an inverted row: a sturdy bar or low solid table), if it says. */
export const noteOf = (lib: Library, e: SessionExercise): string | undefined => lib.byId.get(e.exerciseId)?.note;

export const exerciseHeader = (e: SessionExercise): string => (e.variant ? `${e.name} (${e.variant})` : e.name);

/** Exercises with a done set (skipped ones keep what they did), done sets, and volume (weight × reps over done sets). */
export function summaryView(s: Session) {
  const used = s.exercises.filter((e) => e.sets.some((r) => r.done));
  const sets = used.flatMap((e) => e.sets.filter((r) => r.done && r.t !== 'w'));   // warm-ups add no volume
  return { exercises: used.length, sets: sets.length, volume: sets.reduce((v, r) => v + r.weight * r.reps, 0) };
}

/** Search results for the add-exercise list; the user's favourites first. */
export const searchRows = (lib: Library, q: string, favourites: ReadonlySet<string> = new Set()) =>
  searchExercises(lib, q, 8, favourites).map((e) => ({ id: e.id, text: e.name, meta: `${e.equipment} · ${e.primary.join(', ')}`, fav: favourites.has(e.id) }));

/** The user's favourite exercises and how to star one; passed down to the screens that show a star. */
export interface Stars { ids: ReadonlySet<string>; toggle: (id: string) => void }
