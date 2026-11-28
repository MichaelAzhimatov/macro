// 0.2 storage-sync — Store over a key-value backend; every read is validated, every overwrite is safe
import { normalizeDay } from '../0.3-import-export';
import type { Day, Targets } from '../0.1-data-model';
import type { Backend, FoodsRecord, Store } from './store';
import { foodsReader, targetsReader, listReader } from './readers';
import { journal } from './journal';
import { KEY, copyAside, listKeys, makeIo } from './io';
import { dayStore } from './day-store';
import { DELETE_JUMP, mergeDay, mergeFoods, mergeTargets, normKey, type Revisioned } from './merge';
import { stampDay, stampFoods, stampTargets } from './stamp';

const NO_FOODS: FoodsRecord = { foods: [], composites: [], deleted: {} };

export function localStore(backend: Backend = globalThis.localStorage): Store {
  // a damaged blob is replaced: what we remember of the server's copy no longer describes what we hold, so the next push must merge first
  const forget = (key: string) => j.setSeen(key.replace(/^macro\.v1\.day\./, 'day:').replace(/^macro\.v1\./, ''), '');
  const io = makeIo(backend, forget);
  const j = journal(backend, io.problems);
  const days = dayStore(backend, io);
  const { loadDays, loadDay, writeDay } = days;
  const loadFoods = () => io.load(KEY.foods, foodsReader, NO_FOODS);
  const loadTargets = () => io.load(KEY.targets, targetsReader, null) as Revisioned<Targets> | null;
  /** The foods and targets blobs, if they cannot be read. */
  const unreadableBlobs = (): [string, string][] => [[KEY.foods, foodsReader], [KEY.targets, targetsReader]].flatMap(([k, r]) => {
    const raw = backend.getItem(k as string);
    return raw !== null && (r as typeof foodsReader)(raw).errors.length ? [[k as string, raw] as [string, string]] : [];
  });
  const writeFoods = (r: FoodsRecord) => io.save(KEY.foods, foodsReader, JSON.stringify(r));
  const writeTargets = (t: Targets | null) => t && io.save(KEY.targets, targetsReader, JSON.stringify(t));
  /** Merge `day` (made normal first) into what is stored for its date, then store it. */
  const mergeInDay = (day: Day, stamp: boolean) => {
    const norm = normalizeDay(day), old = loadDay(norm.date);
    const next = stamp ? stampDay(norm, old ?? normalizeDay({ date: norm.date })) : norm;   // a new day is an edit of a blank one
    writeDay(old ? mergeDay(old, next) : next);
  };

  return {
    loadDays, loadFoods, loadTargets,
    // every save marks the journal FIRST: if storage is nearly full the write that follows may fail, and a mark with no value behind it is
    // harmless (the next push cleans it), whereas a saved value nobody marked would never be synced
    saveDay: (day) => { j.mark(`day:${day.date}`); mergeInDay(day, true); },
    deleteDay: (date) => {
      const old = loadDay(date);
      if (!old) return;
      const ids = [...old.meals, ...old.training].map((x) => x.id!);
      j.mark(`day:${date}`);
      mergeInDay({ ...normalizeDay({ date }), deleted: [...old.deleted, ...ids] }, true);
    },
    absorbDay: (day) => mergeInDay(day, false),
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
    loadList: (name, validate) => io.load(`macro.v1.${name}`, listReader(validate), []),
    saveList: (name, items, validate) => io.save(`macro.v1.${name}`, listReader(validate), JSON.stringify(items)),
    preserve: (name) => copyAside(backend, `macro.v1.${name}`),
    /** Every kept-aside copy of the named blobs. Days are one key each (`day.<date>`), so asking for 'days' finds those too. */
    kept: (names) => {
      const out: Record<string, string> = {};
      const wanted = (name: string) => names.includes(name) || (names.includes('days') && /^day\.\d{4}-\d{2}-\d{2}$/.test(name));
      for (const key of listKeys(backend)) {
        const m = /^macro\.v1\.(.+)\.corrupt\.\d+$/.exec(key);
        const raw = m && wanted(m[1]!) ? backend.getItem(key) : null;
        if (raw !== null) out[key.slice('macro.v1.'.length)] = raw;
      }
      return out;
    },
    dirty: () => j.read().dirty,
    mark: j.mark, clean: j.clean, seen: (k) => j.read().seen[k], setSeen: j.setSeen,
    initSync: () => j.init(() => [...loadDays().map((d) => `day:${d.date}`), ...(loadFoods().foods.length ? ['foods'] : []), ...(loadTargets() ? ['targets'] : [])]),
    damaged: io.damaged,
    acknowledgeProblems: () => io.acknowledge(() => [...days.unreadable(), ...unreadableBlobs()]),
    problems: () => [...new Set([...io.problems.values()].flat()), ...io.lasting().map((k) => `${k}: a damaged copy was kept here`)],
  };
}
