// 0.2 storage-sync — Store over a key-value backend; every read is validated, every overwrite is safe
import { exportJson } from '../0.3-import-export';
import type { Backend, Store } from './store';
import { daysReader, foodsReader, targetsReader, listReader } from './readers';
import type { Reader } from './readers';

const KEY = { days: 'macro.v1.days', foods: 'macro.v1.foods', targets: 'macro.v1.targets' };

/** Overwrite `key`, first copying whatever is stored now to `<key>.corrupt.<n>` if it is not fully readable
 *  (or the caller already knows it is not). */
function guardedSave(backend: Backend, key: string, read: Reader<unknown>, text: string, known = false) {
  const old = backend.getItem(key);
  if (old !== null && (known || read(old).errors.length > 0)) {
    let n = 0;
    while (backend.getItem(`${key}.corrupt.${n}`) !== null) n++;
    backend.setItem(`${key}.corrupt.${n}`, old);
  }
  backend.setItem(key, text);
}

export function localStore(backend: Backend = globalThis.localStorage): Store {
  const problems = new Map<string, string[]>();

  const load = <T>(key: string, read: Reader<T>, empty: T): T => {
    const raw = backend.getItem(key);
    if (raw === null) return empty;
    const r = read(raw);
    problems.set(key, r.errors.map((e) => `${key}: ${e}`));
    return r.value;
  };
  const save = (key: string, read: Reader<unknown>, text: string, known = false) =>
    guardedSave(backend, key, read, text, known);
  const loadDays = () => load(KEY.days, daysReader, []);
  const writeDays = (days: Parameters<typeof exportJson>[0]) =>
    save(KEY.days, daysReader, exportJson([...days].sort((a, b) => a.date.localeCompare(b.date))));

  return {
    loadDays,
    saveDay: (day) => writeDays([...loadDays().filter((d) => d.date !== day.date), day]),
    deleteDay: (date) => writeDays(loadDays().filter((d) => d.date !== date)),
    loadFoods: () => load(KEY.foods, foodsReader, { foods: [], composites: [] }),
    saveFoods: (data) => save(KEY.foods, foodsReader, JSON.stringify(data)),
    loadTargets: () => load(KEY.targets, targetsReader, null),
    saveTargets: (t) => save(KEY.targets, targetsReader, JSON.stringify(t)),
    loadList: (name, validate) => load(`macro.v1.${name}`, listReader(validate), []),
    // a list's validator is only known to loadList, so a prior load's problems stand in for it
    saveList: (name, items) => {
      const key = `macro.v1.${name}`;
      save(key, listReader((raw) => ({ items: [], errors: Array.isArray(raw) ? [] : ['not a list'] })), JSON.stringify(items), (problems.get(key)?.length ?? 0) > 0);
    },
    problems: () => [...problems.values()].flat(),
  };
}
