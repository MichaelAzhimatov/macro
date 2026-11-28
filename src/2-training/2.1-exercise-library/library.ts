// 2.1 exercise-library — the exercise list: deterministic search and name-to-id lookup
import raw from './exercises.json';

export type Kind = 'weight' | 'bodyweight' | 'assisted' | 'timed';

export interface ExerciseInfo {
  id: string;
  name: string;
  aliases?: string[];
  primary: string[];
  secondary: string[];
  equipment: string;
  kind: Kind;
}

export interface Library {
  all: ExerciseInfo[];
  byId: Map<string, ExerciseInfo>;
  names: Map<string, string>;   // normalised name or alias -> id
  errors: string[];             // extra exercises that were skipped, and why
}

/** The slimmed free-exercise-db list (Unlicense); see README for source and how it is rebuilt. */
export const BUNDLED = raw as unknown as ExerciseInfo[];

const singular = (t: string) => (t.length > 2 && t.endsWith('s') && !t.endsWith('ss') && !t.endsWith('us') ? t.slice(0, -1) : t);
const words = (s: string) => s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).map(singular);

/** Lower-case, punctuation and hyphens as spaces, plurals trimmed: "Pull-Ups" and "pull up" agree. */
export const norm = (s: string) => words(s).join(' ');

/** The bundled list plus the user's own exercises; an extra that clashes with anything is skipped and reported. */
export function makeLibrary(extra: ExerciseInfo[] = [], base: ExerciseInfo[] = BUNDLED): Library {
  const lib: Library = { all: [], byId: new Map(), names: new Map(), errors: [] };
  const add = (e: ExerciseInfo): string | null => {
    const keys = [...new Set([e.name, ...(e.aliases ?? [])].map(norm))];
    if (lib.byId.has(e.id)) return `duplicate id "${e.id}"`;
    const clash = keys.find((k) => !k || lib.names.has(k));
    if (clash !== undefined) return `name or alias "${clash}" is already taken`;
    keys.forEach((k) => lib.names.set(k, e.id));
    lib.byId.set(e.id, e);
    lib.all.push(e);
    return null;
  };
  for (const e of [...base, ...extra]) {
    const why = add(e);
    if (why) lib.errors.push(`exercise "${e.name}" skipped: ${why}`);
  }
  return lib;
}

/** A logged name, alias or id to an exercise id, or null when the library does not know it. */
export const resolveExercise = (lib: Library, name: string): string | null =>
  lib.byId.has(name) ? name : (lib.names.get(norm(name)) ?? null);

/** 0 exact name/alias, 1 prefix, 2 all words in the name, 3 in name+muscles+equipment, 4 also secondary muscles, 9 none. */
function rank(e: ExerciseInfo, q: string, qw: string[]): number {
  const names = [e.name, ...(e.aliases ?? [])].map(norm);
  if (names.includes(q)) return 0;
  if (names.some((n) => n.startsWith(q))) return 1;
  const all = (hay: string[]) => qw.every((w) => hay.some((h) => h.startsWith(w)));
  if (all(words(e.name))) return 2;
  const near = [...names.flatMap((n) => n.split(' ')), ...e.primary.flatMap(words), ...words(e.equipment)];
  if (all(near)) return 3;
  return all([...near, ...e.secondary.flatMap(words)]) ? 4 : 9;
}

/** Best matches first: by rank, then shorter name, then alphabetical. Same query, same answer. */
export function searchExercises(lib: Library, query: string, limit = 20): ExerciseInfo[] {
  const q = norm(query);
  if (!q) return [];
  const qw = q.split(' ');
  return lib.all
    .map((e) => ({ e, r: rank(e, q, qw) }))
    .filter((x) => x.r < 9)
    .sort((a, b) => a.r - b.r || a.e.name.length - b.e.name.length || a.e.name.localeCompare(b.e.name))
    .slice(0, limit)
    .map((x) => x.e);
}
