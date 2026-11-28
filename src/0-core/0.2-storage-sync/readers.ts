// 0.2 storage-sync — readers: stored text in, clean value plus a list of problems out
import { importJson } from '../0.3-import-export';
import type { Day, Targets } from '../0.1-data-model';
import type { FoodsRecord } from './merge';

export type Reader<T> = (text: string) => { value: T; errors: string[] };

const MACROS = ['cal', 'protein', 'carb', 'fat', 'sugar', 'fiber'];
const TARGETS = ['cal', 'protein', 'carb', 'fat', 'sugarMax', 'fiberMin'];
type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const good = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const isFood = (f: unknown) =>
  isObj(f) && typeof f.key === 'string' && (f.per === 'g' || f.per === 'unit') &&
  isObj(f.macros) && MACROS.every((k) => good((f.macros as Obj)[k]));
const isComposite = (c: unknown) => isObj(c) && typeof c.key === 'string' && typeof c.expands === 'string';

/** Wrap a reader of parsed JSON so unparseable text becomes a problem, not an exception. */
function json<T>(empty: T, read: (raw: unknown) => { value: T; errors: string[] }): Reader<T> {
  return (text) => {
    try { return read(JSON.parse(text)); } catch (e) { return { value: empty, errors: [`not valid JSON (${(e as Error).message})`] }; }
  };
}

export const daysReader: Reader<Day[]> = (text) => {
  const r = importJson(text);
  return { value: r.days, errors: r.errors };
};

export const foodsReader = json<FoodsRecord>({ foods: [], composites: [], deleted: {} }, (raw) => {
  const o = isObj(raw) ? raw : {};
  const foods = Array.isArray(o.foods) ? o.foods : [];
  const comps = Array.isArray(o.composites) ? o.composites : [];
  const errors = [
    ...foods.filter((f) => !isFood(f)).map((f) => `skipped bad food ${isObj(f) ? JSON.stringify(f.key) : '?'}`),
    ...comps.filter((c) => !isComposite(c)).map(() => 'skipped bad composite'),
  ];
  const dead = isObj(o.deleted) ? Object.fromEntries(Object.entries(o.deleted).filter(([, v]) => typeof v === 'number' && Number.isFinite(v))) : {};
  const rev = (x: Obj) => ({ ...x, rev: Number.isInteger(x.rev) && (x.rev as number) >= 0 ? x.rev : 0 });   // everything read back has a rev
  return { value: { foods: foods.filter(isFood).map(rev), composites: comps.filter(isComposite).map(rev), deleted: dead as Record<string, number> } as FoodsRecord, errors };
});

export const targetsReader = json<Targets | null>(null, (raw) =>
  isObj(raw) && TARGETS.every((k) => good(raw[k]))
    ? { value: Object.fromEntries([...TARGETS.map((k) => [k, raw[k]]), ...(Number.isInteger(raw.rev) && (raw.rev as number) >= 0 ? [['rev', raw.rev]] : [])]) as unknown as Targets, errors: [] }
    : { value: null, errors: ['targets are not six non-negative numbers'] });

export const listReader = <T>(validate: (raw: unknown) => { items: T[]; errors: string[] }): Reader<T[]> =>
  json<T[]>([], (raw) => { const r = validate(raw); return { value: r.items, errors: r.errors }; });
