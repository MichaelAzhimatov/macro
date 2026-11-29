// 6.5 app-state — checks a stored in-progress workout before it is trusted (structure only)
import { asObj } from '../../0-core/0.3-import-export/index';
import type { Session } from '../../2-training/2.3-live-session/index';

const fin = (v: unknown) => typeof v === 'number' && Number.isFinite(v);

function exercise(r: unknown) {
  const e = asObj(r), t = asObj(e.target);
  if (typeof e.exerciseId !== 'string' || typeof e.name !== 'string') throw new Error('exercise needs exerciseId and name');
  if (!fin(t.sets) || !fin(t.restSec) || !(fin(t.reps) || typeof t.reps === 'string')) throw new Error('bad target');
  if (e.note !== undefined && (typeof e.note !== 'string' || e.note.length > 200)) throw new Error('note must be text of at most 200 characters');
  if (e.group !== undefined && !(Number.isInteger(e.group) && (e.group as number) > 0)) throw new Error('group must be a positive whole number');
  if (!Array.isArray(e.sets) || !e.sets.every((s) => fin(asObj(s).weight) && fin(asObj(s).reps) && typeof asObj(s).done === 'boolean')) throw new Error('bad sets');
}

/** `loadList`/`saveList` validator for the one stored session; a bad one is reported and left unrestored. */
export function validateSession(raw: unknown): { items: Session[]; errors: string[] } {
  const items: Session[] = [], errors: string[] = [];
  for (const r of Array.isArray(raw) ? raw : []) {
    try {
      const o = asObj(r);
      if (typeof o.name !== 'string' || typeof o.startedAt !== 'string' || Number.isNaN(Date.parse(o.startedAt))) throw new Error('bad session header');
      if (!Array.isArray(o.exercises)) throw new Error('exercises must be a list');
      o.exercises.forEach(exercise);
      items.push(o as unknown as Session);
    } catch (e) { errors.push(`session: ${(e as Error).message}`); }
  }
  return { items: items.slice(0, 1), errors };
}
