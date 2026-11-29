// 0.2 storage-sync — one validator per row table: what counts as a row of that table; unknown fields are dropped
import { SET_TYPES, validRpe } from '../0.1-data-model';
import { isValidIso } from '../0.3-import-export';
import type { Row, Table } from './rows';

type Check = (v: unknown) => boolean;
const text = (max: number, min = 0): Check => (v) => typeof v === 'string' && v.length >= min && v.length <= max;
const num = (max: number, min = 0): Check => (v) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
const int = (max: number): Check => (v) => num(max)(v) && Number.isInteger(v);
const time: Check = (v) => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
const orNull = (c: Check): Check => (v) => v === null || c(v);

interface Spec { required: Record<string, Check>; optional?: Record<string, Check>; check?: (r: Row) => string | null }   // `check` is for rules across fields (none needed yet)

const MACRO = num(1_000_000);
/** Every table must have one: adding a table to 0.2's TABLES fails the build here until its validator is written. */
const SPEC: Record<Table, Spec> = {
  meals: { required: { at: orNull(time), name: text(500), cal: MACRO, protein: MACRO, carb: MACRO, fat: MACRO, sugar: MACRO, fiber: MACRO, q: num(100) } },
  workout_entries: { required: { at: orNull(time), exercise: text(200, 1) }, optional: { variant: text(80), note: text(200) } },   // one exercise done on a date; its sets are rows that point at it
  workout_sets: { required: { entry: text(100, 1), n: int(10_000), load: num(10_000), reps: num(100_000) }, optional: { t: (v) => SET_TYPES.includes(v as 'w'), rpe: validRpe } },   // t: w warm-up, d drop, f failure (absent = working); rpe 5-10 in halves
  sessions: { required: { name: text(200), start: orNull(time), end: orNull(time), minutes: orNull(num(1_440)) } },
  weighins: { required: { at: orNull(time), lb: orNull(num(700, 50)) } },
  sleep: { required: { bed: orNull(time), wake: orNull(time), hours: orNull(num(24)) } },
  body: { required: { site: text(80, 1), value: num(100_000, -100_000), at: orNull(time) } },
  notes: { required: { text: text(10_000) } },
};

/**
 * The row cleaned for its table (known fields only), or why it is refused. A deleted row may leave out the fields of a live one
 * (a tombstone is often bare), but what it does carry must still be sane.
 */
export function validateRow(table: Table, row: Row): { row: Row } | { reason: string } {
  const spec = SPEC[table];
  if (!isValidIso(row.date)) return { reason: 'date is not a real date' };
  if (!Number.isSafeInteger(row.rev) || row.rev < 0) return { reason: 'rev must be a whole number from 0' };
  if (row.deleted !== undefined && row.deleted !== true) return { reason: 'deleted must be true or absent' };
  const out: Row = { id: row.id, date: row.date, rev: row.rev, ...(row.deleted ? { deleted: true as const } : {}) };
  for (const [fields, mustHave] of [[spec.required, !row.deleted], [spec.optional ?? {}, false]] as const) {
    for (const [name, ok] of Object.entries(fields)) {
      if (row[name] === undefined) { if (mustHave) return { reason: `missing ${name}` }; continue; }
      if (!ok(row[name])) return { reason: `bad ${name}` };
      out[name] = row[name];
    }
  }
  const problem = row.deleted ? null : spec.check?.(out);
  return problem ? { reason: problem } : { row: out };
}
