// 2.3 live-session — warm-up rows, the per-session note, and supersets (exercises grouped so the rest comes after the last one)
import { warmupSets } from './warmup';
import type { Session, SessionExercise } from './session';

const on = (s: Session, i: number, f: (e: SessionExercise) => SessionExercise): Session =>
  s.exercises[i] ? { ...s, exercises: s.exercises.map((e, k) => (k === i ? f(e) : e)) } : s;

export const WARMUP_REST_SEC = 60;   // rest after a warm-up row, whatever the exercise's own rest
const MAX_NOTE = 200;

/** Put warm-up rows before the sets (bar x 10, 50 %, 70 %, 85 % of the first working load). Barbell lifts only, and only once. */
export const addWarmups = (s: Session, i: number): Session => on(s, i, (e) => {
  const first = e.sets.find((r) => r.t !== 'w');
  if (!first || !e.barbell || e.sets.some((r) => r.t === 'w')) return e;
  return { ...e, sets: [...warmupSets(first.weight).map((w): SessionExercise['sets'][number] => ({ ...w, done: false, t: 'w' })), ...e.sets] };
});

export const setNote = (s: Session, i: number, note: string): Session =>
  on(s, i, ({ note: _old, ...e }) => (note ? { ...e, note: note.slice(0, MAX_NOTE) } : e));

/** Whether the "superset with next" button applies: there is a next exercise and it is not already in this exercise's group (two ungrouped exercises qualify). */
export const canSupersetWithNext = (s: Session, i: number): boolean => {
  const here = s.exercises[i], next = s.exercises[i + 1];
  return !!here && !!next && (here.group === undefined || next.group !== here.group);
};

/** Join the next exercise to this one's superset (making one if there is none). Only the next exercise is pulled in, so nothing is left alone in a group. */
export function supersetWithNext(s: Session, i: number): Session {
  const here = s.exercises[i], next = s.exercises[i + 1];
  if (!here || !next || (here.group !== undefined && next.group === here.group)) return s;
  const t = next.group === undefined ? s : ungroup(s, i + 1);   // leaving another group may dissolve it
  const g = here.group ?? Math.max(0, ...t.exercises.map((e) => e.group ?? 0)) + 1;
  return { ...t, exercises: t.exercises.map((e, k) => (k === i || k === i + 1 ? { ...e, group: g } : e)) };
}

/** Take an exercise out of its superset; a group left with one exercise is dissolved. */
export function ungroup(s: Session, i: number): Session {
  const g = s.exercises[i]?.group;
  if (g === undefined) return s;
  const left = s.exercises.filter((e, k) => k !== i && e.group === g).length;
  return { ...s, exercises: s.exercises.map((e, k) => { const { group, ...rest } = e; return k === i || (left < 2 && group === g) ? rest : e; }) };
}

const hasWork = (e: SessionExercise) => !e.skipped && e.sets.some((r) => !r.done && r.t !== 'w');   // warm-ups are not part of the superset

/** True when the rest timer starts after the last working set of exercise `i`'s turn: it is not in a superset, or no later exercise of its group has working sets left. */
export const restAfter = (s: Session, i: number): boolean => {
  const g = s.exercises[i]?.group;
  return g === undefined || !s.exercises.some((e, k) => k > i && e.group === g && hasWork(e));
};

/** Rest in seconds after ticking row `j` of exercise `i`: a warm-up row gets a short rest, a superset gives none until its last exercise, else the exercise's own rest. */
export const restFor = (s: Session, i: number, j: number): number | null => {
  const e = s.exercises[i];
  return !e ? null : e.sets[j]?.t === 'w' ? WARMUP_REST_SEC : restAfter(s, i) ? e.target.restSec : null;
};

/** In a superset, the next exercise of the group with working sets left (after `i`, wrapping round). Null for a warm-up row (stay and finish the warm-ups), outside a superset, or when nothing is left. */
export function supersetNext(s: Session, i: number, j?: number): number | null {
  const g = s.exercises[i]?.group;
  if (g === undefined || (j !== undefined && s.exercises[i]!.sets[j]?.t === 'w')) return null;
  const n = s.exercises.length;
  for (let d = 1; d < n; d++) {
    const k = (i + d) % n, e = s.exercises[k]!;
    if (e.group === g && hasWork(e)) return k;
  }
  return null;
}
