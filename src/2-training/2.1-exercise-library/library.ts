// 2.1 exercise-library — the exercise list: deterministic search and name-to-id lookup
import { ADDITIONS } from './additions';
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
  loose: Map<string, string>;   // the same with filler words (machine, seated, cable...) removed
  bag: Map<string, string>;     // the same with words sorted, so "leg curl seated" finds "Seated Leg Curl"
  errors: string[];             // extra exercises that were skipped, and why
}

/** The slimmed free-exercise-db list (Unlicense; see README) plus our own staples (additions.ts). */
export const BUNDLED = [...(raw as unknown as ExerciseInfo[]), ...ADDITIONS];

const singular = (t: string) => (t.length > 2 && t.endsWith('s') && !t.endsWith('ss') && !t.endsWith('us') ? t.slice(0, -1) : t);
const SAME: Record<string, string> = { db: 'dumbbell', bb: 'barbell', kb: 'kettlebell' };
const words = (s: string) => s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean).map(singular).map((w) => SAME[w] ?? w);
/** Words that describe the setup, not the exercise; ignored when no exact match exists. */
const FILLER = new Set(['machine', 'selector', 'plate', 'loaded', 'seated', 'standing', 'single', 'dual', 'cable']);

/** Lower-case, punctuation and hyphens as spaces, plurals trimmed: "Pull-Ups" and "pull up" agree. */
export const norm = (s: string) => words(s).join(' ');

const looseKey = (s: string) => words(s).filter((w) => !FILLER.has(w)).join(' ');
const bagKey = (s: string) => words(s).sort().join(' ');

/** The bundled list plus the user's own exercises; an extra that clashes with anything is skipped and reported. */
export function makeLibrary(extra: ExerciseInfo[] = [], base: ExerciseInfo[] = BUNDLED): Library {
  const lib: Library = { all: [], byId: new Map(), names: new Map(), loose: new Map(), bag: new Map(), errors: [] };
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
  for (const e of order) {
    for (const k of [e.name, ...(e.aliases ?? [])].map(norm)) {
      const loose = looseKey(k), bag = bagKey(k);
      if (loose && !lib.loose.has(loose)) lib.loose.set(loose, e.id);
      if (!lib.bag.has(bag)) lib.bag.set(bag, e.id);
    }
  }
  return lib;
}

const direct = (lib: Library, s: string): string | null => (lib.byId.has(s) ? s : (lib.names.get(norm(s)) ?? null));

/** Strip a trailing qualifier: "squat (selector)" and "squat, neutral grip" give the variant "selector" / "neutral grip". */
const tidy = (s: string) => s.replace(/^[\s,()]+|[\s,()]+$/g, '');

/**
 * A logged name to an exercise id plus the qualifier that was stripped (the "variant", kept for display).
 * Tries, in order: the whole name; the name with its qualifier words folded in ("Leg Curl (seated)" is "Seated Leg Curl");
 * the text before "(" and before ","; then the same with filler words ignored. Null when nothing matches.
 */
export function resolveWithVariant(lib: Library, name: string): { id: string; variant: string } | null {
  const full = name.trim();
  const noParen = tidy(full.split('(')[0]!);
  const bases = [...new Set([full, noParen, tidy(noParen.split(',')[0]!)].filter(Boolean))];
  const variantOf = (b: string) => tidy(full.slice(b.length));
  const whole = direct(lib, full);
  if (whole) return { id: whole, variant: '' };
  for (const b of bases.slice(1)) {
    const folded = lib.bag.get(bagKey(`${b} ${variantOf(b)}`));   // the qualifier turned out to be part of the name
    if (folded) return { id: folded, variant: '' };
    const id = direct(lib, b);
    if (id) return { id, variant: variantOf(b) };
  }
  for (const b of bases) {
    const id = looseKey(b) ? lib.loose.get(looseKey(b)) : undefined;
    if (id) return { id, variant: variantOf(b) };
  }
  return null;
}

/** A logged name, alias or id to an exercise id, or null when the library does not know it. */
export const resolveExercise = (lib: Library, name: string): string | null => resolveWithVariant(lib, name)?.id ?? null;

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
