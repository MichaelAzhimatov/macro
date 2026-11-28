// 6.5 app-state — the user's own exercise names: aliases ("my squat" is Squat) and custom exercises, kept on the phone
import { asObj } from '../../0-core/0.3-import-export/index';
import type { Store } from '../../0-core/0.2-storage-sync/index';
import { makeLibrary, norm, type ExerciseInfo, type Kind, type Library } from '../../2-training/2.1-exercise-library/index';

export interface AliasRow { name: string; id: string }
const KINDS: Kind[] = ['weight', 'bodyweight', 'assisted', 'timed'];

/** Rows that read; bad ones are reported (and a copy of the stored list is kept aside before it is overwritten). */
function rows<T>(raw: unknown, one: (o: Record<string, unknown>) => T): { items: T[]; errors: string[] } {
  const items: T[] = [], errors: string[] = [];
  for (const r of Array.isArray(raw) ? raw : []) { try { items.push(one(asObj(r))); } catch (e) { errors.push((e as Error).message); } }
  return { items, errors };
}
const text = (v: unknown, what: string) => { if (typeof v !== 'string' || !v.trim()) throw new Error(`${what} must be text`); return v; };

export const validateAliases = (raw: unknown) => rows<AliasRow>(raw, (o) => ({ name: text(o.name, 'name'), id: text(o.id, 'id') }));
export const validateCustom = (raw: unknown) => rows<ExerciseInfo>(raw, (o) => {
  if (!KINDS.includes(o.kind as Kind)) throw new Error('kind is not valid');
  const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
  return { id: text(o.id, 'id'), name: text(o.name, 'name'), primary: list(o.primary), secondary: list(o.secondary), equipment: typeof o.equipment === 'string' ? o.equipment : 'other', kind: o.kind as Kind };
});

export const addAlias = (rows: AliasRow[], name: string, id: string): AliasRow[] =>
  [...rows.filter((r) => norm(r.name) !== norm(name)), { name: norm(name), id }];

export function addCustom(list: ExerciseInfo[], name: string): ExerciseInfo[] {
  const clean = name.trim().replace(/\s+/g, ' ');
  const id = `custom-${norm(clean).replace(/\s+/g, '-')}`;
  return !clean || list.some((e) => e.id === id) ? list
    : [...list, { id, name: clean, primary: [], secondary: [], equipment: 'other', kind: 'weight' }];
}

/** The library with the user's names; rebuilt (so `lib()` is always current) after each change. */
export function startExercises(store: Store) {
  let aliases = store.loadList('aliases', validateAliases);
  let custom = store.loadList('exercises', validateCustom);
  const build = () => makeLibrary(custom, Object.fromEntries(aliases.map((a) => [a.name, a.id])));
  let lib: Library = build();
  return {
    lib: () => lib,
    problems: () => lib.errors,
    confirmAlias: (name: string, id: string) => { aliases = addAlias(aliases, name, id); store.saveList('aliases', aliases, validateAliases); lib = build(); },
    addCustomExercise: (name: string) => { custom = addCustom(custom, name); store.saveList('exercises', custom, validateCustom); lib = build(); },
  };
}
