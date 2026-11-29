// 0.3 import-export — turns untrusted parsed records into clean Day objects; JSON in/out
import { emptyDay } from '../0.1-data-model';
import { isValidIso } from './validate';
import { hash } from './hash';
import { makeSet, SET_TYPES, validRpe } from '../0.1-data-model';
import type { Day, Meal, Exercise, SetEntry, SetExtra, Session } from '../0.1-data-model';

type Obj = Record<string, unknown>;
type Warn = (msg: string) => void;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const BLANK = new Set(['', '—', '-', '–']);   // "no value" as older logs wrote it

/** A number, or `fallback` when absent. A value that is present but not a number is reported. */
function numField<F extends number | null>(v: unknown, fallback: F, warn: Warn, path: string): number | F {
  if (v === undefined || v === null || v === '') return fallback;
  const n = Number(v);
  if (Number.isFinite(n)) return n;
  warn(`${path} ${JSON.stringify(v)} is not a number, set to ${fallback}`);
  return fallback;
}
const timeField = (v: unknown, warn: Warn, path: string): string | null => {
  if (v === undefined || v === null || (typeof v === 'string' && BLANK.has(v))) return null;
  if (typeof v === 'string' && /^\d{1,2}:\d{2}$/.test(v)) return v;
  warn(`${path} ${JSON.stringify(v)} is not a time (HH:MM), set to none`);
  return null;
};
const text = (v: unknown, warn: Warn, path: string, required = false): string => {
  if (typeof v === 'string') return v;
  if (required) throw new Error(`${path} must be text`);
  if (v !== undefined && v !== null) warn(`${path} ${JSON.stringify(v)} is not text, set to empty`);
  return '';
};
/** The object entries of a list. Dropped entries are reported, except nulls (holes carry no data). */
function entries(v: unknown, warn: Warn, path: string): { item: Obj; i: number }[] {
  if (v !== undefined && v !== null && !Array.isArray(v)) throw new Error(`${path} must be a list`);
  const out: { item: Obj; i: number }[] = [];
  (v as unknown[] | undefined | null)?.forEach((item, i) => {
    if (isObj(item)) out.push({ item, i });
    else if (item !== null && item !== undefined) warn(`${path}[${i}] is not an object, dropped`);
  });
  return out;
}

const rev = (v: unknown): number => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : 0);
/** The id a meal or exercise already has, else one made from where it sits, so re-imports give the same ids. */
const idOf = (v: unknown, prefix: string, seed: string): string => (typeof v === 'string' && v && v.length <= 100 ? v : prefix + hash(seed));

function meal(m: Obj, warn: Warn, p: string, seed: string): Meal {
  const mac = (k: string) => {
    const n = numField(m[k], 0, warn, `${p}.${k}`);
    if (n < 0) { warn(`${p}.${k} negative, set to 0`); return 0; }
    return n;
  };
  let q = mac('q');
  if (q > 100) { warn(`${p}.q above 100, set to 100`); q = 100; }
  const at = timeField(m.at, warn, `${p}.at`), name = text(m.name, warn, `${p}.name`, true);
  return {
    id: idOf(m.id, 'm', `${seed}|${at}|${name}`), rev: rev(m.rev), at, name,
    cal: mac('cal'), protein: mac('protein'), carb: mac('carb'), fat: mac('fat'), sugar: mac('sugar'), fiber: mac('fiber'), q,
  };
}

/** A set's type and RPE, or undefined; a bad value is dropped with a warning. */
function extra(v: unknown, warn: Warn, p: string): SetExtra | undefined {
  if (!isObj(v)) return undefined;
  const t = SET_TYPES.includes(v.t as 'w') ? (v.t as 'w' | 'd' | 'f') : undefined, rpe = validRpe(v.rpe) ? v.rpe : undefined;
  if ((v.t !== undefined && !t) || (v.rpe !== undefined && rpe === undefined)) warn(`${p} has a bad set type or RPE, dropped`);
  return t || rpe !== undefined ? { ...(t ? { t } : {}), ...(rpe !== undefined ? { rpe } : {}) } : undefined;
}

function exercise(e: Obj, warn: Warn, p: string, seed: string): Exercise {
  const sets: SetEntry[] = [];
  const raw = e.sets;
  const id = idOf(e.id, 'x', `${seed}|${timeField(e.at, () => {}, '')}|${text(e.exercise, () => {}, '')}`);
  if (raw !== undefined && raw !== null && !Array.isArray(raw)) warn(`${p}.sets is not a list, dropped`);
  (Array.isArray(raw) ? raw : []).forEach((s, i) => {
    const [w, r] = Array.isArray(s) ? [Number(s[0]), Number(s[1])] : [NaN, NaN];
    // a set without an id gets one made from where it sits, once: an import gives the same ids every time (the app gives new sets fresh ids before this)
    const x = extra(s?.[3], warn, `${p}.sets[${i}]`);
    if (Number.isFinite(w) && Number.isFinite(r) && s[0] !== null && s[1] !== null) sets.push(makeSet(w, r, typeof s[2] === 'string' && s[2] && s[2].length <= 100 ? s[2] : `s${hash(`${seed}|${id}|${i}`)}`, x));
    else if (s !== null) warn(`${p}.sets[${i}] ${JSON.stringify(s)} is not [weight, reps], dropped`);
  });
  const at = timeField(e.at, warn, `${p}.at`), name = text(e.exercise, warn, `${p}.exercise`, true);
  const variant = text(e.variant, warn, `${p}.variant`).trim();
  const note = text(e.note, warn, `${p}.note`).trim().slice(0, 200);   // this session's note for the exercise
  return { id, rev: rev(e.rev), at, exercise: name, ...(variant ? { variant } : {}), ...(note ? { note } : {}), sets };
}

function session(s: unknown, warn: Warn): Session | null {
  if (s === null || s === undefined) return null;
  if (!isObj(s)) { warn('session is not an object, dropped'); return null; }
  return {
    name: text(s.name, warn, 'session.name'), start: timeField(s.start, warn, 'session.start'),
    end: timeField(s.end, warn, 'session.end'), minutes: numField(s.minutes, null, warn, 'session.minutes'),
  };
}

/** `warn` gets one message (prefixed with the date) for each value it coerced or dropped, once per day. */
export function normalizeDay(raw: unknown, warn: Warn = () => {}): Day {
  if (!isObj(raw) || !isValidIso(raw.date)) throw new Error('missing or invalid date');
  const day = emptyDay(raw.date);
  const seen = new Set<string>();
  const w: Warn = (m) => { if (!seen.has(m)) { seen.add(m); warn(`${day.date}: ${m}`); } };
  const wt = isObj(raw.weight) ? raw.weight : {};
  const sl = isObj(raw.sleep) ? raw.sleep : {};
  day.weight = { lb: numField(wt.lb, null, w, 'weight.lb'), at: timeField(wt.at, w, 'weight.at') };
  day.sleep = {
    bed: timeField(sl.bed, w, 'sleep.bed'), wake: timeField(sl.wake, w, 'sleep.wake'), hours: numField(sl.hours, null, w, 'sleep.hours'),
  };
  const dead = new Set(Array.isArray(raw.deleted) ? raw.deleted.filter((x): x is string => typeof x === 'string') : []);
  day.deleted = [...dead].sort();
  const alive = <T extends { id?: string }>(xs: T[]) => xs.filter((x) => !dead.has(x.id!));
  day.meals = alive(entries(raw.meals, w, 'meals').map(({ item, i }) => meal(item, w, `meals[${i}]`, `${day.date}|${i}`)));
  day.training = alive(entries(Array.isArray(raw.training) || raw.training == null ? raw.training : (w(`training ${JSON.stringify(raw.training)} is not a list, treated as empty`), []), w, 'training').map(({ item, i }) => exercise(item, w, `training[${i}]`, `${day.date}|${i}`)));
  const rv = isObj(raw.revs) ? raw.revs : {};
  for (const g of Object.keys(day.revs) as (keyof Day['revs'])[]) day.revs[g] = rev(rv[g]);
  day.session = session(raw.session, w);
  const body = isObj(raw.body) ? raw.body : {};
  // the measurement time: `bodyAt` in our own format, `body.at` in the legacy one; never a site
  day.bodyAt = raw.bodyAt !== undefined ? timeField(raw.bodyAt, w, 'bodyAt') : timeField(body.at, w, 'body.at');
  for (const [k, v] of Object.entries(body)) {
    if (k === 'at') continue;
    const n = numField(v, null, w, `body.${k}`);
    if (n !== null) day.body[k] = n;
  }
  day.notes = text(raw.notes, w, 'notes');
  return day;
}

/** Normalise every record; unreadable ones go to errors (with their date if known). */
export function normalizeAll(raw: unknown): { days: Day[]; errors: string[] } {
  const rows = Array.isArray(raw) ? raw : isObj(raw) && Array.isArray(raw.days) ? raw.days : null;
  if (!rows) return { days: [], errors: ['no list of days found'] };
  const days: Day[] = [];
  const errors: string[] = [];
  rows.forEach((r, i) => {
    try { days.push(normalizeDay(r, (w) => errors.push(w))); } catch (e) {
      const date = isObj(r) && typeof r.date === 'string' ? r.date : `record #${i + 1}`;
      errors.push(`${date}: ${(e as Error).message}`);
    }
  });
  return { days, errors };
}

export function exportJson(days: Day[]): string {
  return JSON.stringify(days, null, 2);
}

export function importJson(text: string): { days: Day[]; errors: string[] } {
  try { return normalizeAll(JSON.parse(text)); } catch (e) {
    return { days: [], errors: [`not valid JSON: ${(e as Error).message}`] };
  }
}
