// 0.2 storage-sync — Store over a key-value backend, validating everything it reads
import { importJson, exportJson } from '../0.3-import-export';
import type { Day, Food, Composite, Targets } from '../0.1-data-model';
import type { Backend, Store } from './store';

const KEY = { days: 'macro.v1.days', foods: 'macro.v1.foods', targets: 'macro.v1.targets' };
const MACROS = ['cal', 'protein', 'carb', 'fat', 'sugar', 'fiber'];
const TARGETS = ['cal', 'protein', 'carb', 'fat', 'sugarMax', 'fiberMin'];
type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const good = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const isFood = (f: unknown) =>
  isObj(f) && typeof f.key === 'string' && (f.per === 'g' || f.per === 'unit') &&
  isObj(f.macros) && MACROS.every((k) => good((f.macros as Obj)[k]));
const isComposite = (c: unknown) => isObj(c) && typeof c.key === 'string' && typeof c.expands === 'string';

export function localStore(backend: Backend = globalThis.localStorage): Store {
  const problems = new Map<string, string[]>();
  const report = (kind: string, list: string[]) => problems.set(kind, list.map((p) => `${kind}: ${p}`));

  /** Keep a copy of a blob we could not fully read before it is ever overwritten. */
  const guardWrite = (key: string) => {
    const raw = backend.getItem(key);
    if (raw !== null && (problems.get(key)?.length ?? 0) > 0 && backend.getItem(key + '.corrupt') === null) {
      backend.setItem(key + '.corrupt', raw);
    }
  };
  const readJson = (key: string): unknown => {
    const raw = backend.getItem(key);
    if (raw === null) return undefined;
    try { return JSON.parse(raw); } catch (e) { report(key, [`not valid JSON (${(e as Error).message})`]); return undefined; }
  };

  const loadDays = (): Day[] => {
    const raw = backend.getItem(KEY.days);
    if (raw === null) return [];
    const r = importJson(raw);
    report(KEY.days, r.errors);
    return r.days;
  };
  const writeDays = (days: Day[]) => {
    loadDays();
    guardWrite(KEY.days);
    backend.setItem(KEY.days, exportJson([...days].sort((a, b) => a.date.localeCompare(b.date))));
  };

  return {
    loadDays,
    saveDay: (day) => writeDays([...loadDays().filter((d) => d.date !== day.date), day]),
    deleteDay: (date) => writeDays(loadDays().filter((d) => d.date !== date)),
    loadFoods() {
      const raw = readJson(KEY.foods);
      const o = isObj(raw) ? raw : {};
      const foods = (Array.isArray(o.foods) ? o.foods : []) as unknown[];
      const comps = (Array.isArray(o.composites) ? o.composites : []) as unknown[];
      const errs = [...foods.filter((f) => !isFood(f)).map((f) => `skipped bad food ${isObj(f) ? JSON.stringify(f.key) : '?'}`),
        ...comps.filter((c) => !isComposite(c)).map(() => 'skipped bad composite')];
      if (raw !== undefined || !problems.has(KEY.foods)) report(KEY.foods, errs);
      return { foods: foods.filter(isFood) as Food[], composites: comps.filter(isComposite) as Composite[] };
    },
    saveFoods(data) { guardWrite(KEY.foods); backend.setItem(KEY.foods, JSON.stringify(data)); },
    loadTargets() {
      const raw = readJson(KEY.targets);
      if (raw === undefined) return null;
      if (isObj(raw) && TARGETS.every((k) => good(raw[k]))) { report(KEY.targets, []); return raw as unknown as Targets; }
      report(KEY.targets, ['targets are not six non-negative numbers']);
      return null;
    },
    saveTargets(t) { guardWrite(KEY.targets); backend.setItem(KEY.targets, JSON.stringify(t)); },
    loadList(name, validate) {
      const key = `macro.v1.${name}`;
      const raw = readJson(key);
      if (raw === undefined) return [];
      const r = validate(raw);
      report(key, r.errors);
      return r.items;
    },
    saveList(name, items) {
      const key = `macro.v1.${name}`;
      guardWrite(key);
      backend.setItem(key, JSON.stringify(items));
    },
    problems: () => [...problems.values()].flat(),
  };
}
