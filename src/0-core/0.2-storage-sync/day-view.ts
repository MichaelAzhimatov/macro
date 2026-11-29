// 0.2 storage-sync — a Day is only a view: built from the rows of one date, and turned back into the rows an edit changed
import { emptyDay, makeSet, type Day, type Exercise, type Meal, type SetEntry, type SetExtra } from '../0.1-data-model';
import { canon } from './merge';
import { DAY_TABLES, stampRow, tombstone, type DayTable, type Row } from './rows';

export type Rows = Record<DayTable, Row[]>;
/** Every table's rows for one date. */
export const emptyRows = (): Rows => Object.fromEntries(DAY_TABLES.map((t) => [t, []])) as unknown as Rows;

const MACROS = ['cal', 'protein', 'carb', 'fat', 'sugar', 'fiber'] as const;
const byTime = <T extends { at: string | null; id?: string }>(a: T, b: T) => (a.at ?? '99:99').localeCompare(b.at ?? '99:99') || (a.id ?? '').localeCompare(b.id ?? '');
const newest = (rows: Row[]) => rows.reduce((a, b) => (b.rev > a.rev || (b.rev === a.rev && b.id > a.id) ? b : a));
const maxRev = (rows: Row[]) => rows.reduce((n, r) => Math.max(n, r.rev), 0);
const plain = (r: Row) => { const { rev: _r, deleted: _d, ...rest } = r; return canon(rest); };
const live = (rows: Row[]) => rows.filter((r) => !r.deleted);

/** The live rows a Day stands for. Revs are those the Day carries; `diffDay` replaces them by what is stored. An exercise is an entry row plus
 *  one row per set; a set's id is the one stored on the set (never its position), its place is the field `n`. */
export function rowsOfDay(day: Day): Rows {
  const { date } = day, rows = emptyRows();
  for (const m of day.meals) rows.meals.push({ id: m.id!, date, rev: m.rev ?? 0, at: m.at, name: m.name, ...Object.fromEntries(MACROS.map((k) => [k, m[k]])), q: m.q });
  for (const e of day.training) {
    rows.workout_entries.push({ id: e.id!, date, rev: e.rev ?? 0, at: e.at, exercise: e.exercise, ...(e.variant ? { variant: e.variant } : {}), ...(e.note ? { note: e.note } : {}) });
    e.sets.forEach(([load, reps, id, x], i) => rows.workout_sets.push({ id: id!, date, rev: e.rev ?? 0, entry: e.id!, n: i + 1, load, reps, ...(x?.t ? { t: x.t } : {}), ...(x?.rpe !== undefined ? { rpe: x.rpe } : {}) }));
  }
  if (day.session) rows.sessions.push({ id: `session-${date}`, date, rev: day.revs.session, ...day.session });
  if (day.weight.lb !== null || day.weight.at !== null) rows.weighins.push({ id: `weight-${date}`, date, rev: day.revs.weight, at: day.weight.at, lb: day.weight.lb });
  if (day.sleep.bed !== null || day.sleep.wake !== null || day.sleep.hours !== null) rows.sleep.push({ id: `sleep-${date}`, date, rev: day.revs.sleep, ...day.sleep });
  for (const [site, value] of Object.entries(day.body)) rows.body.push({ id: `body-${date}-${site}`, date, rev: day.revs.body, site, value, at: day.bodyAt });
  if (day.notes) rows.notes.push({ id: `notes-${date}`, date, rev: day.revs.notes, text: day.notes });
  return rows;
}

/** The Day the screens use, from every row stored for `date`. Sets of a deleted entry are hidden, whatever copy of them a phone holds. */
export function dayOfRows(date: string, rows: Rows): Day {
  const day = emptyDay(date);
  day.meals = live(rows.meals).map((r): Meal => ({ id: r.id, rev: r.rev, at: r.at as string | null, name: r.name as string, ...Object.fromEntries(MACROS.map((k) => [k, r[k] as number])) as Pick<Meal, (typeof MACROS)[number]>, q: r.q as number })).sort(byTime);
  const sets = new Map<string, Row[]>();
  for (const r of live(rows.workout_sets)) sets.set(r.entry as string, [...(sets.get(r.entry as string) ?? []), r]);
  for (const e of live(rows.workout_entries)) {
    const mine = (sets.get(e.id) ?? []).sort((a, b) => (a.n as number) - (b.n as number) || (a.id < b.id ? -1 : 1));
    day.training.push({ id: e.id, rev: Math.max(e.rev, maxRev(mine)), at: e.at as string | null, exercise: e.exercise as string, ...(e.variant ? { variant: e.variant as string } : {}), ...(e.note ? { note: e.note as string } : {}), sets: mine.map((r): SetEntry => makeSet(r.load as number, r.reps as number, r.id, { t: r.t as SetExtra['t'], rpe: r.rpe as number | undefined })) } as Exercise);
  }
  day.training.sort(byTime);
  day.deleted = [...new Set([...rows.meals, ...rows.workout_entries, ...rows.workout_sets].filter((r) => r.deleted).map((r) => r.id))].sort();
  const one = (t: DayTable, id: string) => rows[t].find((r) => r.id === id);
  const s = one('sessions', `session-${date}`), w = one('weighins', `weight-${date}`), sl = one('sleep', `sleep-${date}`), n = one('notes', `notes-${date}`);
  if (s && !s.deleted) day.session = { name: s.name as string, start: s.start as string | null, end: s.end as string | null, minutes: s.minutes as number | null };
  if (w && !w.deleted) day.weight = { lb: w.lb as number | null, at: w.at as string | null };
  if (sl && !sl.deleted) day.sleep = { bed: sl.bed as string | null, wake: sl.wake as string | null, hours: sl.hours as number | null };
  if (n && !n.deleted) day.notes = n.text as string;
  const sites = live(rows.body);
  for (const r of sites) day.body[r.site as string] = r.value as number;
  day.bodyAt = sites.length ? (newest(sites).at as string | null) : null;
  day.revs = { weight: w?.rev ?? 0, sleep: sl?.rev ?? 0, body: maxRev(rows.body), session: s?.rev ?? 0, notes: n?.rev ?? 0 };
  return day;
}

/** The single fields of a day that `cleared` can name: 'weight', 'sleep', 'session', 'notes', and 'body:<site>'. */
const FIELD_ROW: Record<string, [DayTable, string]> = { weight: ['weighins', 'weight-'], sleep: ['sleep', 'sleep-'], session: ['sessions', 'session-'], notes: ['notes', 'notes-'] };

/** A set keeps the place (`n`) it already has while the order is unchanged, so deleting or adding a sibling does not re-stamp the others (two phones editing different sets must not collide). */
function keepPlaces(sets: Row[], stored: Row[]) {
  const had = new Map(stored.map((r) => [r.id, r.n as number]));
  const last = new Map<string, number>();
  for (const r of sets) {
    const prev = last.get(r.entry as string) ?? 0, old = had.get(r.id);
    r.n = old !== undefined && old > prev ? old : prev + 1;
    last.set(r.entry as string, r.n as number);
  }
}

/** The rows an edit changed, by table: `day` is what the caller wants the date to look like, `stored` what is stored now (deleted rows included).
 *  Nothing is ever deleted because it is missing from `day` (a stale copy cannot delete): only ids listed in `day.deleted` (a meal, an exercise
 *  entry or a set) and the fields named in `cleared` are. A deleted meal, entry or set stays deleted; a single field can be set again. */
export function diffDay(day: Day, stored: Rows, cleared: string[] = []): Rows {
  const next = rowsOfDay(day), out = emptyRows(), dead = new Set(day.deleted);
  keepPlaces(next.workout_sets, stored.workout_sets);
  const hard = new Set<DayTable>(['meals', 'workout_entries', 'workout_sets']);
  for (const t of DAY_TABLES) {
    const have = new Map(stored[t].map((r) => [r.id, r]));
    for (const r of next[t]) {
      const was = have.get(r.id);
      if (was?.deleted && (hard.has(t) || plain(r) === plain(was))) continue;   // a deleted row stays deleted unless a single field is set to something else
      const stamped = stampRow(r, was);
      if (!was || stamped.rev !== was.rev || stamped.deleted !== was.deleted) out[t].push(stamped);
    }
    if (hard.has(t)) for (const was of stored[t]) if (!was.deleted && dead.has(was.id)) out[t].push(tombstone(was, true));
  }
  for (const name of cleared) {
    const [t, prefix] = FIELD_ROW[name] ?? ['body', `body-${day.date}-${name.slice(5)}`];
    const was = stored[t].find((r) => r.id === (FIELD_ROW[name] ? `${prefix}${day.date}` : prefix));
    if (was && !was.deleted && !out[t].some((r) => r.id === was.id)) out[t].push(tombstone(was));
  }
  return out;
}
