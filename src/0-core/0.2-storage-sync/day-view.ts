// 0.2 storage-sync — a Day is only a view: built from the rows of one date, and turned back into the rows an edit changed
import { emptyDay, type Day, type Exercise, type Meal } from '../0.1-data-model';
import { TABLES, stampRow, tombstone, type Row, type Table } from './rows';

export type Rows = Record<Table, Row[]>;
/** Every table's rows for one date. */
export const emptyRows = (): Rows => Object.fromEntries(TABLES.map((t) => [t, []])) as unknown as Rows;

const MACROS = ['cal', 'protein', 'carb', 'fat', 'sugar', 'fiber'] as const;
const byTime = <T extends { at: string | null; id?: string }>(a: T, b: T) => (a.at ?? '99:99').localeCompare(b.at ?? '99:99') || (a.id ?? '').localeCompare(b.id ?? '');
const newest = (rows: Row[]) => rows.reduce((a, b) => (b.rev > a.rev || (b.rev === a.rev && b.id > a.id) ? b : a));
const maxRev = (rows: Row[]) => rows.reduce((n, r) => Math.max(n, r.rev), 0);

/** The live rows a Day stands for. Revs are those the Day carries; `diffDay` replaces them by what is stored. */
export function rowsOfDay(day: Day): Rows {
  const { date } = day, rows = emptyRows();
  for (const m of day.meals) rows.meals.push({ id: m.id!, date, rev: m.rev ?? 0, at: m.at, name: m.name, ...Object.fromEntries(MACROS.map((k) => [k, m[k]])), q: m.q });
  for (const e of day.training) {
    const head = { entry: e.id!, date, rev: e.rev ?? 0, at: e.at, exercise: e.exercise, ...(e.variant ? { variant: e.variant } : {}) };
    if (!e.sets.length) rows.workout_sets.push({ id: `${e.id}.0`, set_no: 0, ...head });
    e.sets.forEach(([load, reps], i) => rows.workout_sets.push({ id: `${e.id}.${i + 1}`, set_no: i + 1, load, reps, ...head }));
  }
  if (day.session) rows.sessions.push({ id: `session-${date}`, date, rev: day.revs.session, ...day.session });
  if (day.weight.lb !== null || day.weight.at !== null) rows.weighins.push({ id: `weight-${date}`, date, rev: day.revs.weight, at: day.weight.at, lb: day.weight.lb });
  if (day.sleep.bed !== null || day.sleep.wake !== null || day.sleep.hours !== null) rows.sleep.push({ id: `sleep-${date}`, date, rev: day.revs.sleep, ...day.sleep });
  for (const [site, value] of Object.entries(day.body)) rows.body.push({ id: `body-${date}-${site}`, date, rev: day.revs.body, site, value, at: day.bodyAt });
  if (day.notes) rows.notes.push({ id: `notes-${date}`, date, rev: day.revs.notes, text: day.notes });
  return rows;
}

const live = (rows: Row[]) => rows.filter((r) => !r.deleted);

/** The Day the screens use, from every row stored for `date` (deleted rows are only counted, for `deleted` and `revs`). */
export function dayOfRows(date: string, rows: Rows): Day {
  const day = emptyDay(date);
  day.meals = live(rows.meals).map((r): Meal => ({ id: r.id, rev: r.rev, at: r.at as string | null, name: r.name as string, ...Object.fromEntries(MACROS.map((k) => [k, r[k] as number])) as Pick<Meal, (typeof MACROS)[number]>, q: r.q as number })).sort(byTime);
  const entries = new Map<string, Row[]>();
  for (const r of rows.workout_sets) entries.set(r.entry as string, [...(entries.get(r.entry as string) ?? []), r]);
  const gone: string[] = rows.meals.filter((r) => r.deleted).map((r) => r.id);
  for (const [id, all] of entries) {
    const rs = live(all);
    if (!rs.length) { gone.push(id); continue; }
    const head = newest(rs);
    const sets = rs.filter((r) => (r.set_no as number) >= 1).sort((a, b) => (a.set_no as number) - (b.set_no as number)).map((r): [number, number] => [r.load as number, r.reps as number]);
    day.training.push({ id, rev: maxRev(rs), at: head.at as string | null, exercise: head.exercise as string, ...(head.variant ? { variant: head.variant as string } : {}), sets } as Exercise);
  }
  day.training.sort(byTime);
  day.deleted = [...new Set(gone)].sort();
  const one = (t: Table, id: string) => rows[t].find((r) => r.id === id);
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

/** The rows an edit changed, by table: `day` is what the caller wants the date to look like, `stored` what is stored now (deleted rows included).
 *  Never deletes a meal or an entry that is merely missing: only ids listed in `day.deleted`, sets missing from an entry the day holds,
 *  and the day's own single fields (weigh-in, sleep, session, notes, body sites) that were cleared. A deleted meal or entry stays deleted. */
export function diffDay(day: Day, stored: Rows): Rows {
  const next = rowsOfDay(day), out = emptyRows();
  const dead = new Set(day.deleted);
  for (const t of TABLES) {
    const have = new Map(stored[t].map((r) => [r.id, r]));
    const want = new Set(next[t].map((r) => r.id));
    const own = t !== 'meals' && t !== 'workout_sets';                         // single fields may come back after a delete
    for (const r of next[t]) {
      const was = have.get(r.id);
      if (was?.deleted && !own) continue;
      const stamped = stampRow(r, was);
      if (!was || stamped.rev !== was.rev || stamped.deleted !== was.deleted) out[t].push(stamped);
    }
    const entries = new Set(next.workout_sets.map((r) => r.entry));
    for (const was of stored[t]) {
      if (was.deleted || want.has(was.id)) continue;
      const listed = t === 'meals' ? dead.has(was.id) : t === 'workout_sets' ? dead.has(was.entry as string) || entries.has(was.entry) : true;
      if (listed) out[t].push(tombstone(was, !own));
    }
  }
  return out;
}
