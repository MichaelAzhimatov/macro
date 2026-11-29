// 2.1 exercise-library — the exercise list: deterministic search and name-to-id lookup
import { ADDITIONS } from './additions';
import raw from './exercises.json';
import { bagKey, looseKey, norm, words } from './words';

export type Kind = 'weight' | 'bodyweight' | 'assisted' | 'timed';

/** The joints a lift can stress, for the safety rules. */
export type Joint = 'spine-load' | 'shoulder-overhead' | 'shoulder' | 'knee' | 'hip' | 'ankle' | 'elbow' | 'wrist' | 'neck';
/** Every joint, for pickers and validation (e.g. which joint an injury affects). */
export const JOINTS: Joint[] = ['spine-load', 'shoulder-overhead', 'shoulder', 'knee', 'hip', 'ankle', 'elbow', 'wrist', 'neck'];
/** The movement, for finding a stand-in that does the same job. */
export type Pattern = 'squat' | 'hinge' | 'lunge' | 'h-push' | 'v-push' | 'h-pull' | 'v-pull' | 'curl' | 'tri-ext' | 'leg-curl' | 'leg-ext' | 'calf' | 'core' | 'carry' | 'cardio' | 'raise' | 'shrug' | 'hip-ext' | 'abduct';

export interface ExerciseInfo {
  id: string;
  name: string;
  aliases?: string[];
  primary: string[];
  secondary: string[];
  equipment: string;
  kind: Kind;
  // Safety data (see scripts/exercise-tags.mjs). Absent means unknown, and the rules then act cautiously and say so.
  joints?: Joint[];       // [] = known to stress none
  level?: 1 | 2 | 3;      // 1 easy to learn ... 3 technical
  compound?: boolean;     // false = isolation
  rack?: boolean;         // needs a rack or a spotter
  swap?: string;          // name of a safer exercise with the same job
  pattern?: Pattern;      // hand-tagged exercises only
  note?: string;          // shown wherever the exercise appears in a plan (e.g. what it needs)
  tagSource?: 'hand' | 'derived';   // only hand tags can certify an exercise as safe
}

/** A logged name resolved: `exact` is safe to prefill from; `suggested` needs the user to confirm it once. */
export interface Resolved { id: string; variant: string; confidence: 'exact' | 'suggested' }

export interface Library {
  all: ExerciseInfo[];
  byId: Map<string, ExerciseInfo>;
  names: Map<string, string>;   // normalised name or alias -> id
  loose: Map<string, string[]>; // the same with filler words (machine, seated, cable...) removed; shortest name first
  bag: Map<string, string[]>;   // the same with words sorted, so "leg curl seated" finds "Seated Leg Curl"
  byWord: Map<string, string[]>; // every word of a name or alias -> exercises using it (to narrow partial matches)
  errors: string[];             // extra exercises that were skipped, and why
  cache: Map<string, Resolved | null>;   // resolved names (the list never changes after makeLibrary)
}

export type Group = 'chest' | 'back' | 'legs' | 'shoulders' | 'arms' | 'core';
const GROUP: Record<string, Group> = {
  chest: 'chest', lats: 'back', 'middle back': 'back', 'lower back': 'back', traps: 'back',
  quadriceps: 'legs', hamstrings: 'legs', glutes: 'legs', calves: 'legs', adductors: 'legs', abductors: 'legs',
  shoulders: 'shoulders', neck: 'shoulders', biceps: 'arms', triceps: 'arms', forearms: 'arms', abdominals: 'core',
};
/** The main muscle groups an exercise works (from its primary muscles), without repeats. */
export const groupsOf = (e: ExerciseInfo): Group[] => [...new Set(e.primary.flatMap((m) => (GROUP[m] ? [GROUP[m]] : [])))];

/** The slimmed free-exercise-db list (Unlicense; see README) plus our own staples (additions.ts). */
export const BUNDLED = [...(raw as unknown as ExerciseInfo[]), ...ADDITIONS];

/**
 * The bundled list plus the user's own exercises and aliases (`userAliases`: logged name to exercise id).
 * An extra exercise or alias that clashes with anything is skipped and reported.
 */
export function makeLibrary(extra: ExerciseInfo[] = [], userAliases: Record<string, string> = {}, base: ExerciseInfo[] = BUNDLED): Library {
  const lib: Library = { all: [], byId: new Map(), names: new Map(), loose: new Map(), bag: new Map(), byWord: new Map(), errors: [], cache: new Map() };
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
  const order = [...lib.all].sort((a, b) => a.name.length - b.name.length || a.name.localeCompare(b.name));
  const push = (m: Map<string, string[]>, k: string, id: string) => { if (k && !m.get(k)?.includes(id)) m.set(k, [...(m.get(k) ?? []), id]); };
  const index = (id: string, key: string) => {
    push(lib.loose, looseKey(key), id);
    push(lib.bag, bagKey(key), id);
    for (const w of words(key)) push(lib.byWord, w, id);
  };
  for (const e of order) for (const k of [e.name, ...(e.aliases ?? [])]) index(e.id, k);
  for (const [alias, id] of Object.entries(userAliases)) {
    const k = norm(alias);
    if (!lib.byId.has(id)) lib.errors.push(`alias "${alias}" skipped: unknown exercise "${id}"`);
    else if (!k || (lib.names.has(k) && lib.names.get(k) !== id)) lib.errors.push(`alias "${alias}" skipped: already taken`);
    else { lib.names.set(k, id); index(id, alias); }
  }
  return lib;
}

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

/** Best matches first: the user's favourites, then by rank, shorter name, alphabetical. Same query, same answer. */
export function searchExercises(lib: Library, query: string, limit = 20, favourites: ReadonlySet<string> = new Set()): ExerciseInfo[] {
  const q = norm(query);
  if (!q) return [];
  const qw = q.split(' ');
  return lib.all
    .map((e) => ({ e, r: rank(e, q, qw) }))
    .filter((x) => x.r < 9)
    .map((x) => ({ ...x, r: x.r >= 1 && x.r <= 2 && x.e.aliases?.length && qw.every((w) => words(x.e.name).includes(w)) ? 0.5 : x.r }))   // a staple (it has aliases) goes first when the query words are whole words of its name: "leg" is Leg Press, not Stiff-Legged
    .sort((a, b) => +favourites.has(b.e.id) - +favourites.has(a.e.id) || a.r - b.r || a.e.name.length - b.e.name.length || a.e.name.localeCompare(b.e.name))
    .slice(0, limit)
    .map((x) => x.e);
}
