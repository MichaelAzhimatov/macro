// 2.3 live-session — warm-up rows, the per-session note, and supersets (exercises grouped so the rest comes after the last one)
import { warmupSets } from './warmup';
import type { Session, SessionExercise } from './session';

const on = (s: Session, i: number, f: (e: SessionExercise) => SessionExercise): Session =>
  s.exercises[i] ? { ...s, exercises: s.exercises.map((e, k) => (k === i ? f(e) : e)) } : s;

/** Put warm-up rows before the sets (bar x 10, 50 %, 70 %, 85 % of the first working load). Does nothing for bodyweight or assisted lifts, or if there already are some. */
export const addWarmups = (s: Session, i: number): Session => on(s, i, (e) => {
  const first = e.sets.find((r) => !r.warmup);
  if (!first || e.bodyweight || e.assisted || e.sets.some((r) => r.warmup)) return e;
  return { ...e, sets: [...warmupSets(first.weight).map((w): SessionExercise['sets'][number] => ({ ...w, done: false, warmup: true })), ...e.sets] };
});

export const setNote = (s: Session, i: number, note: string): Session =>
  on(s, i, ({ note: _old, ...e }) => (note ? { ...e, note } : e));

/** Make the exercises at `indexes` (2 or more) one superset. */
export function groupExercises(s: Session, indexes: number[]): Session {
  const ids = [...new Set(indexes)].filter((i) => s.exercises[i]);
  if (ids.length < 2) return s;
  const g = Math.max(0, ...s.exercises.map((e) => e.group ?? 0)) + 1;
  return { ...s, exercises: s.exercises.map((e, k) => (ids.includes(k) ? { ...e, group: g } : e)) };
}

/** Take an exercise out of its superset; a group left with one exercise is dissolved. */
export function ungroup(s: Session, i: number): Session {
  const g = s.exercises[i]?.group;
  if (g === undefined) return s;
  const left = s.exercises.filter((e, k) => k !== i && e.group === g).length;
  return { ...s, exercises: s.exercises.map((e, k) => { const { group, ...rest } = e; return k === i || (left < 2 && group === g) ? rest : e; }) };
}

/** True when the rest timer starts after a set of exercise `i`: it is not in a superset, or no later exercise of its group has sets left. */
export const restAfter = (s: Session, i: number): boolean => {
  const g = s.exercises[i]?.group;
  return g === undefined || !s.exercises.some((e, k) => k > i && e.group === g && !e.skipped && e.sets.some((r) => !r.done));
};

/** In a superset, the next exercise of the group with sets left (after `i`, wrapping round); null when `i` is not in one or nothing is left. */
export function supersetNext(s: Session, i: number): number | null {
  const g = s.exercises[i]?.group;
  if (g === undefined) return null;
  const n = s.exercises.length;
  for (let d = 1; d < n; d++) {
    const k = (i + d) % n, e = s.exercises[k]!;
    if (e.group === g && !e.skipped && e.sets.some((r) => !r.done)) return k;
  }
  return null;
}
