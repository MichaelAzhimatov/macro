// 0.2 storage-sync — Store over a key-value backend; every read is validated, every overwrite is safe
import { exportJson } from '../0.3-import-export';
import type { Backend, Store } from './store';
import { daysReader, foodsReader, targetsReader, listReader } from './readers';
import type { Reader } from './readers';

const KEY = { days: 'macro.v1.days', foods: 'macro.v1.foods', targets: 'macro.v1.targets' };

/** Copy what is stored at `key` to `<key>.corrupt.<n>`, unless an identical copy is already there. */
function copyAside(backend: Backend, key: string) {
  const old = backend.getItem(key);
  if (old === null) return;
  let n = 0;
  for (let c = backend.getItem(`${key}.corrupt.${n}`); c !== null; c = backend.getItem(`${key}.corrupt.${++n}`)) {
    if (c === old) return;
  }
  backend.setItem(`${key}.corrupt.${n}`, old);
}

/** Overwrite `key`, first copying whatever is stored now aside if it is not fully readable. */
function guardedSave(backend: Backend, key: string, read: Reader<unknown>, text: string) {
  const old = backend.getItem(key);
  if (old !== null && read(old).errors.length > 0) copyAside(backend, key);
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
  const save = (key: string, read: Reader<unknown>, text: string) => guardedSave(backend, key, read, text);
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
    saveList: (name, items, validate) => save(`macro.v1.${name}`, listReader(validate), JSON.stringify(items)),
    preserve: (name) => copyAside(backend, `macro.v1.${name}`),
    kept: (names) => {
      const out: Record<string, string> = {};
      for (const name of names) for (let n = 0, v = backend.getItem(`macro.v1.${name}.corrupt.0`); v !== null; v = backend.getItem(`macro.v1.${name}.corrupt.${++n}`)) out[`${name}.corrupt.${n}`] = v;
      return out;
    },
    problems: () => [...problems.values()].flat(),
  };
}
