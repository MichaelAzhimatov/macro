// 0.2 storage-sync — Store over a key-value backend; every read is validated, every overwrite is safe
import { normalizeDay } from '../0.3-import-export';
import { makeSet, type Day, type Targets } from '../0.1-data-model';
import type { Backend, FoodsRecord, Store } from './store';
import { foodsReader, targetsReader, listReader } from './readers';
import { journal } from './journal';
import { KEY, copyAside, listKeys, makeIo } from './io';
import { rowStore } from './row-store';
import { oneDay, rowMigration, rowsOfOldDay } from './migrate-rows';
import { diffDay, dayOfRows } from './day-view';
import { DAY_TABLES, OWNED_DATE, OWNED_TABLES, isRow, rowsReader, tombstone, type DayTable, type Row, type Table } from './rows';
import { newId } from '../0.1-data-model';
import { DELETE_JUMP, mergeFoods, mergeTargets, normKey, type Revisioned } from './merge';
import { isAdapted, ownedLists } from './row-lists';
import { stampFoods, stampTargets } from './stamp';

const NO_FOODS: FoodsRecord = { foods: [], composites: [], deleted: {} };
const rowKey = (t: Table, r: Row) => `${t}:${r.id}@${r.date}`;

export function localStore(backend: Backend = globalThis.localStorage): Store {
  // a damaged blob is replaced: what we remember of the server's copy no longer describes what we hold, so the next push must merge first
  const forget = (key: string) => j.setSeen(key.replace(/^macro\.v1\./, ''), '');
  const io = makeIo(backend, forget, (kind) => { if (kind === 'days') j.resetCursors(); });
  const j = journal(backend, io.problems);
  const rs = rowStore(backend, io);
  const migrate = rowMigration(backend, io, rs, j);
  const owned = ownedLists(backend, io, rs, j.markMany);
  /** A date with no readable row at all is not a day (a torn key leaves nothing to show). */
  const loadDay = (date: string): Day | undefined => { migrate(); const rows = rs.rowsOf(date); return DAY_TABLES.some((t) => rows[t].length) ? dayOfRows(date, rows) : undefined; };
  const loadDays = (): Day[] => { migrate(); return rs.dates().flatMap((d) => loadDay(d) ?? []); };
  const loadFoods = () => io.load(KEY.foods, foodsReader, NO_FOODS);
  const loadTargets = () => io.load(KEY.targets, targetsReader, null) as Revisioned<Targets> | null;
  /** The foods and targets blobs, if they cannot be read. */
  const unreadableBlobs = (): [string, string][] => [[KEY.foods, foodsReader], [KEY.targets, targetsReader]].flatMap(([k, r]) => {
    const raw = backend.getItem(k as string);
    return raw !== null && (r as typeof foodsReader)(raw).errors.length ? [[k as string, raw] as [string, string]] : [];
  });
  const writeFoods = (r: FoodsRecord) => io.save(KEY.foods, foodsReader, JSON.stringify(r));
  const writeTargets = (t: Targets | null) => t && io.save(KEY.targets, targetsReader, JSON.stringify(t));
  /** Mark the journal FIRST, then write: on a nearly full phone the write may fail, and a mark with no value behind it is harmless (the
   *  next push cleans it), whereas a saved value nobody marked would never be synced. */
  const putRows = (rows: Record<DayTable, Row[]>) => {
    j.markMany(DAY_TABLES.flatMap((t) => rows[t].map((r) => rowKey(t, r))));
    for (const t of DAY_TABLES) rs.put(t, rows[t]);
  };
  /** An exercise entry or set the app made without an id (a finished workout) gets a fresh one here, never one made from its content or position,
   *  which something deleted may already hold. Imported days already carry ids (0.3 gives them stable ones), so this does not touch them. */
  const withSetIds = (day: Day): Day => (Array.isArray(day.training)   // anything else is left for normalizeDay to clean
    ? { ...day, training: day.training.map((e) => (!e || typeof e !== 'object' ? e : { ...e, id: e.id ?? newId(), sets: Array.isArray(e.sets) ? e.sets.map((s) => (!Array.isArray(s) || s[2] ? s : makeSet(s[0], s[1], newId(), s[3]) as typeof s)) : e.sets })) }
    : day);
  const edit = (date: string, day: Day, cleared: string[] = []) => {
    migrate();
    putRows(diffDay(normalizeDay(withSetIds(day)), rs.rowsOf(date), cleared));
  };

  return {
    loadDays, loadFoods, loadTargets,
    saveDay: (day) => edit(day.date, day),
    clearFields: (date, fields) => edit(date, loadDay(date) ?? normalizeDay({ date }), fields),
    deleteDay: (date) => {
      migrate();
      const rows = rs.rowsOf(date);
      putRows(Object.fromEntries(DAY_TABLES.map((t) => [t, rows[t].filter((r) => !r.deleted).map((r) => tombstone(r, t === 'meals' || t === 'workout_entries' || t === 'workout_sets'))])) as Record<DayTable, Row[]>);
    },
    absorbDay: (day) => { migrate(); const rows = rowsOfOldDay(normalizeDay(day)); for (const t of DAY_TABLES) rs.put(t, rows[t]); },
    absorbRows: (table, rows) => { migrate(); rs.put(table, rows.filter(isRow)); },
    getRow: (table, date, id) => (migrate(), rs.load(table, date).find((r) => r.id === id)),
    cursor: (table) => j.read().cursors[table] ?? 0,
    setCursor: (table, seq) => j.setCursor(table, seq),
    saveFoods: (data) => { j.mark('foods'); writeFoods(mergeFoods(loadFoods(), stampFoods({ deleted: {}, ...data }, loadFoods()))); },
    deleteFood: (key) => {
      const old = loadFoods(), food = old.foods.find((f) => normKey(f.key) === normKey(key));
      if (!food) return;
      j.mark('foods');
      writeFoods(mergeFoods(old, { foods: [], composites: [], deleted: { [`f:${normKey(key)}`]: (food.rev ?? 0) + DELETE_JUMP } }));
    },
    absorbFoods: (data) => writeFoods(mergeFoods(loadFoods(), { deleted: {}, ...data })),
    saveTargets: (t) => { j.mark('targets'); writeTargets(stampTargets(t, loadTargets())); },
    absorbTargets: (t) => writeTargets(mergeTargets(loadTargets(), t)),
    loadList: (name, validate) => isAdapted(name) ? owned.load(name, validate) : io.load(`macro.v1.${name}`, listReader(validate), []),
    saveList: (name, items, validate) => (isAdapted(name) ? owned.save(name, items, validate) : io.save(`macro.v1.${name}`, listReader(validate), JSON.stringify(items))),
    deletedIds: (name) => owned.deletedIds(name),
    preserve: (name) => copyAside(backend, `macro.v1.${name}`),
    kept: (names) => {
      const out: Record<string, string> = {};
      for (const name of names) for (let n = 0, v = backend.getItem(`macro.v1.${name}.corrupt.0`); v !== null; v = backend.getItem(`macro.v1.${name}.corrupt.${++n}`)) out[`${name}.corrupt.${n}`] = v;
      if (names.includes('days')) for (const k of listKeys(backend)) if (new RegExp(`^macro\\.v[12]\\.(day|${[...DAY_TABLES, ...OWNED_TABLES].join('|')})\\b.*\\.corrupt\\.\\d+$`).test(k) || /^macro\.v1\.day\.\d{4}-\d{2}-\d{2}$/.test(k)) out[k.replace(/^macro\./, '')] = backend.getItem(k)!;
      if (names.includes('days')) for (const [k, raw] of rs.unreadable()) out[k.replace(/^macro\./, '')] = raw;   // damaged, not yet copied aside
      return out;
    },
    oldCopies: () => [...listKeys(backend).filter((k) => k === KEY.days || /^macro\.v1\.day\.\d{4}-\d{2}-\d{2}$/.test(k)), ...owned.oldCopies()].sort(),
    dirty: () => j.read().dirty,
    mark: j.mark, clean: j.clean, reject: j.reject, seen: (k) => j.read().seen[k], setSeen: j.setSeen,
    initSync: () => { migrate(); j.init(() => [...rs.dates().flatMap((d) => DAY_TABLES.flatMap((t) => rs.load(t, d).map((r) => rowKey(t, r)))), ...OWNED_TABLES.flatMap((t) => rs.load(t, OWNED_DATE).map((r) => rowKey(t, r))), ...(loadFoods().foods.length ? ['foods'] : []), ...(loadTargets() ? ['targets'] : [])]); },
    damaged: io.damaged,
    acknowledgeProblems: () => { j.clearRejected(); io.acknowledge(() => [...rs.unreadable(), ...unreadableOldDays(), ...unreadableBlobs()]); },
    problems: () => [...new Set([...io.problems.values()].flat()), ...io.lasting().map((k) => `${k}: a damaged copy was kept here`), ...Object.entries(j.read().rejected).map(([k, why]) => `${k}: refused by the server (${why}), not sent`)],
  };
  function unreadableOldDays(): [string, string][] {
    return listKeys(backend).filter((k) => /^macro\.v1\.day\.\d{4}-\d{2}-\d{2}$/.test(k)).flatMap((k) => {
      const raw = backend.getItem(k) ?? '';
      return oneDay(raw).errors.length ? [[k, raw] as [string, string]] : [];
    });
  }
}
