// 0.3 import-export — turns untrusted parsed records into clean Day objects; JSON in/out
import { emptyDay } from '../0.1-data-model';
import { isValidIso } from './validate';
import type { Day, Meal, Exercise, SetEntry, Session } from '../0.1-data-model';

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown): number => (v === '' || v === null || v === undefined ? NaN : Number(v));
const num0 = (v: unknown): number => { const n = num(v); return Number.isFinite(n) ? n : 0; };
const numOrNull = (v: unknown): number | null => { const n = num(v); return Number.isFinite(n) ? n : null; };
const timeOrNull = (v: unknown): string | null => (typeof v === 'string' && /^\d{1,2}:\d{2}$/.test(v) ? v : null);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const str = (v: unknown, req = false): string => {
  if (typeof v === 'string') return v;
  if (req) throw new Error('expected text');
  return '';
};

type Warn = (msg: string) => void;

function meal(m: Obj, warn: Warn): Meal {
  const mac = (v: unknown) => { const n = num0(v); if (n < 0) { warn('negative value set to 0'); return 0; } return n; };
  let q = mac(m.q);
  if (q > 100) { warn('q above 100 set to 100'); q = 100; }
  return {
    at: timeOrNull(m.at), name: str(m.name, true),
    cal: mac(m.cal), protein: mac(m.protein), carb: mac(m.carb),
    fat: mac(m.fat), sugar: mac(m.sugar), fiber: mac(m.fiber), q,
  };
}

function exercise(e: Obj): Exercise {
  const sets = list(e.sets)
    .filter((s): s is unknown[] => Array.isArray(s) && Number.isFinite(num(s[0])) && Number.isFinite(num(s[1])))
    .map((s): SetEntry => [num(s[0]), num(s[1])]);
  const variant = str(e.variant).trim();
  return { at: timeOrNull(e.at), exercise: str(e.exercise, true), ...(variant ? { variant } : {}), sets };
}

function session(s: unknown): Session | null {
  if (!isObj(s)) return null;
  return { name: str(s.name), start: timeOrNull(s.start), end: timeOrNull(s.end), minutes: numOrNull(s.minutes) };
}

/** `warn` gets each distinct fix-up message (prefixed with the date) once per day. */
export function normalizeDay(raw: unknown, warn: Warn = () => {}): Day {
  if (!isObj(raw) || !isValidIso(raw.date)) {
    throw new Error('missing or invalid date');
  }
  const day = emptyDay(raw.date);
  const seen = new Set<string>();
  const once: Warn = (m) => { if (!seen.has(m)) { seen.add(m); warn(`${day.date}: ${m}`); } };
  const w = isObj(raw.weight) ? raw.weight : {};
  const sl = isObj(raw.sleep) ? raw.sleep : {};
  day.weight = { lb: numOrNull(w.lb), at: timeOrNull(w.at) };
  day.sleep = { bed: timeOrNull(sl.bed), wake: timeOrNull(sl.wake), hours: numOrNull(sl.hours) };
  const items = (v: unknown) => {
    if (v !== undefined && v !== null && !Array.isArray(v)) throw new Error('expected a list');
    return list(v).filter(isObj);
  };
  day.meals = items(raw.meals).map((m) => meal(m, once));
  day.training = items(raw.training).map(exercise);
  day.session = session(raw.session);
  for (const [k, v] of Object.entries(isObj(raw.body) ? raw.body : {})) {
    const n = num(v);
    if (Number.isFinite(n)) day.body[k] = n;
  }
  day.notes = str(raw.notes);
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
