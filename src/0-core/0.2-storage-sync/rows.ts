// 0.2 storage-sync — rows: the unit of storage and of sync, and the one rule for merging two copies of a row
import { DELETE_JUMP, canon } from './merge';
import type { Reader } from './readers';

/** The tables a Day is a view of: their rows carry a real date. */
export const DAY_TABLES = ['meals', 'workout_entries', 'workout_sets', 'sessions', 'weighins', 'sleep', 'body', 'notes'] as const;
/** What the user (or the coach) keeps outside any day (DATA.md §9): their rows all carry the one bucket date below. */
export const OWNED_TABLES = ['health_entries', 'labs', 'context', 'routines', 'routine_exercises', 'exercise_names', 'profile', 'plan', 'food_prefs', 'favourites'] as const;
export const TABLES = [...DAY_TABLES, ...OWNED_TABLES] as const;
export type Table = (typeof TABLES)[number];
export type DayTable = (typeof DAY_TABLES)[number];
export type OwnedTable = (typeof OWNED_TABLES)[number];
export const OWNED_DATE = '2000-01-01';
export const isOwned = (t: string): t is OwnedTable => (OWNED_TABLES as readonly string[]).includes(t);
/** Ids are unique within a table (the server merges by table and id across all dates). */
export interface Row { id: string; date: string; rev: number; deleted?: true; [field: string]: unknown }

/** Higher rev wins. Same rev: a deleted row wins, then the larger canonical JSON, so every device picks the same copy. */
export function pickRow(a: Row, b: Row): Row {
  if (a.rev !== b.rev) return a.rev > b.rev ? a : b;
  if (!!a.deleted !== !!b.deleted) return a.deleted ? a : b;
  return canon(a) >= canon(b) ? a : b;
}

/** Everything in either list, one row per id, in id order. */
export function mergeRows(a: Row[], b: Row[]): Row[] {
  const m = new Map<string, Row>();
  for (const r of [...a, ...b]) { const old = m.get(r.id); m.set(r.id, old ? pickRow(old, r) : r); }
  return [...m.values()].sort((p, q) => (p.id < q.id ? -1 : p.id > q.id ? 1 : 0));
}

const withoutRev = (r: Row) => { const { rev: _r, ...rest } = r; return canon(rest); };
/** A row edited here: the rev goes up by one when its content differs from what is stored. */
export function stampRow(next: Row, stored: Row | undefined): Row {
  if (!stored) return next;
  return { ...next, rev: withoutRev(next) === withoutRev(stored) ? stored.rev : stored.rev + 1 };
}
/** A delete is an edit: the same row, marked deleted, one rev higher (it stays readable for history). `hard` is for rows that are never
 *  brought back under the same id (a meal, a set): their delete outranks any run of concurrent edits. */
export const tombstone = (r: Row, hard = false): Row => ({ ...r, deleted: true, rev: r.rev + (hard ? DELETE_JUMP : 1) });

const DATE = /^\d{4}-\d{2}-\d{2}$/;
export const isRow = (r: unknown): r is Row =>
  typeof r === 'object' && r !== null && typeof (r as Row).id === 'string' && (r as Row).id !== '' && DATE.test(String((r as Row).date)) &&
  Number.isInteger((r as Row).rev) && (r as Row).rev >= 0;

/** A stored array of rows: what cannot be read is dropped and reported, the rest stays. */
export const rowsReader: Reader<Row[]> = (text) => {
  let raw: unknown;
  try { raw = JSON.parse(text); } catch (e) { return { value: [], errors: [`not valid JSON (${(e as Error).message})`] }; }
  if (!Array.isArray(raw)) return { value: [], errors: ['expected a list of rows'] };
  const value = raw.filter(isRow), dropped = raw.length - value.length;
  return { value, errors: dropped ? [`${dropped} unreadable ${dropped === 1 ? 'row' : 'rows'} dropped`] : [] };
};
