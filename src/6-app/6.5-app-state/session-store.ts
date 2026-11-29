// 6.5 app-state — checks a stored in-progress workout before it is trusted (structure only)
import { validRpe } from '../../0-core/0.1-data-model/index';
import { asObj } from '../../0-core/0.3-import-export/index';
import type { Session } from '../../2-training/2.3-live-session/index';

const fin = (v: unknown) => typeof v === 'number' && Number.isFinite(v);

function exercise(r: unknown) {
  const e = asObj(r), t = asObj(e.target);
  if (typeof e.exerciseId !== 'string' || typeof e.name !== 'string') throw new Error('exercise needs exerciseId and name');
  if (!fin(t.sets) || !fin(t.restSec) || !(fin(t.reps) || typeof t.reps === 'string')) throw new Error('bad target');
  if (!Array.isArray(e.sets) || !e.sets.every((s) => fin(asObj(s).weight) && fin(asObj(s).reps) && typeof asObj(s).done === 'boolean')) throw new Error('bad sets');
}

/** A bad note or group costs only that field, not the live workout; says what was dropped. */
function tidy(r: unknown, errors: string[]): unknown {
  const e = { ...asObj(r) };
  if (e.note !== undefined && (typeof e.note !== 'string' || e.note.length > 200)) { delete e.note; errors.push('session: a note was not text of at most 200 characters, dropped'); }
  if (e.group !== undefined && !(Number.isInteger(e.group) && (e.group as number) > 0)) { delete e.group; errors.push('session: a superset number was not a positive whole number, dropped'); }
  if (Array.isArray(e.sets)) e.sets = e.sets.map((x) => tidySet(x, errors));
  return e;
}

/** A set row: the older `warmup: true` becomes type 'w'; a bad type or RPE is dropped (the set stays). */
function tidySet(r: unknown, errors: string[]): unknown {
  const { warmup, ...s } = asObj(r) as Record<string, unknown>;
  if (warmup === true && s.t === undefined) s.t = 'w';
  if (s.t !== undefined && !['w', 'd', 'f'].includes(s.t as string)) { delete s.t; errors.push('session: a set type was not recognised, dropped'); }
  if (s.rpe !== undefined && !validRpe(s.rpe)) { delete s.rpe; errors.push('session: an RPE was not 5 to 10 in halves, dropped'); }
  return s;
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
      items.push({ ...o, exercises: o.exercises.map((x) => tidy(x, errors)) } as unknown as Session);
    } catch (e) { errors.push(`session: ${(e as Error).message}`); }
  }
  return { items: items.slice(0, 1), errors };
}
