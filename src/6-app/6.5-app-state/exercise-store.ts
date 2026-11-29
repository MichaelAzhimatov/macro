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

/** Favourite exercises, by id, in the order starred. */
export const validateFavourites = (raw: unknown) => rows<{ id: string }>(raw, (o) => ({ id: text(o.id, 'id') }));
export const toggle = (ids: string[], id: string) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);

export const addAlias = (rows: AliasRow[], name: string, id: string): AliasRow[] =>
  [...rows.filter((r) => norm(r.name) !== norm(name)), { name: norm(name), id }];

export const removeAlias = (rows: AliasRow[], name: string): AliasRow[] => rows.filter((r) => norm(r.name) !== norm(name));

export function addCustom(list: ExerciseInfo[], name: string): ExerciseInfo[] {
  const clean = name.trim().replace(/\s+/g, ' ');
  const id = `custom-${norm(clean).replace(/\s+/g, '-')}`;
  return !clean || list.some((e) => e.id === id) ? list
    : [...list, { id, name: clean, primary: [], secondary: [], equipment: 'other', kind: 'weight' }];
}

/** Why this alias cannot be saved, or null: the exercise must exist, and the text must not already name an exercise or another alias. */
export function aliasProblem(lib: Library, name: string, id: string): string | null {
  const taken = lib.names.get(norm(name));
  if (!norm(name)) return 'Type a name first.';
  if (!lib.byId.has(id)) return 'That exercise is not in the library.';
  return taken && taken !== id ? `"${name}" already names ${lib.byId.get(taken)?.name ?? 'another exercise'}.` : null;
}
/** Why this custom exercise cannot be added, or null: the name must be new. */
export function customProblem(lib: Library, name: string): string | null {
  if (!norm(name)) return 'Type a name first.';
  const taken = lib.names.get(norm(name));
  return taken ? `"${name.trim()}" already names ${lib.byId.get(taken)?.name ?? 'an exercise'}.` : null;
}

/** The library with the user's names; rebuilt (so `lib()` is always current) after each change. */
export function startExercises(store: Store) {
  let aliases = store.loadList('aliases', validateAliases);
  let custom = store.loadList('exercises', validateCustom);
  const build = () => makeLibrary(custom, Object.fromEntries(aliases.map((a) => [a.name, a.id])));
  let lib: Library = build();
  let favourites = store.loadList('favourites', validateFavourites).map((f) => f.id);
  return {
    lib: () => lib,
    favourites: () => favourites,
    /** Read the stored favourites again (after a restore). */
    reloadFavourites: () => { favourites = store.loadList('favourites', validateFavourites).map((f) => f.id); },
    /** Star or unstar an exercise; starred ones rank first in search. */
    toggleFavourite: (id: string) => { favourites = toggle(favourites, id); store.saveList('favourites', favourites.map((x) => ({ id: x })), validateFavourites); },
    aliases: () => aliases,
    /** Take an alias back (a wrong guess); the name is unresolved again until re-confirmed. */
    removeAlias: (name: string) => { aliases = removeAlias(aliases, name); store.saveList('aliases', aliases, validateAliases); lib = build(); },
    problems: () => lib.errors,
    /** Save "name is this exercise"; on refusal nothing is saved and the reason comes back. */
    confirmAlias: (name: string, id: string): { error: string | null } => {
      const error = aliasProblem(lib, name, id);
      if (!error && lib.names.get(norm(name)) !== id) { aliases = addAlias(aliases, name, id); store.saveList('aliases', aliases, validateAliases); lib = build(); }
      return { error };
    },
    addCustomExercise: (name: string): { error: string | null } => {
      const error = customProblem(lib, name);
      if (!error) { custom = addCustom(custom, name); store.saveList('exercises', custom, validateCustom); lib = build(); }
      return { error };
    },
  };
}
