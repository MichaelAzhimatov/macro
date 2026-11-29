// 0.5 sync-client — test support: the user-owned lists (labs, health, routines, aliases ... DATA.md §9) added, edited and deleted on several phones
import { localStore, OWNED_DATE, type Store, type Table } from '../../0.2-storage-sync';
import type { Device } from './net';
import { listOk } from './net';
import type { Op, OpCtx } from './ops';
import type { Rng } from './prng';
import { WIPED, type Oracle } from './oracle';

type Obj = Record<string, unknown>;
type Fresh = () => number;
const num = (t: unknown) => { const m = /(\d+(?:\.\d+)?)$/.exec(String(t ?? '')); return m ? Number(m[1]) : null; };

/** One thing the oracle follows: a list name, the row that holds it, and how to make, read and change its one number. A key never gets a value twice. */
interface Kind { rec: string; list: string; table: Table; rowId: (key: string) => string; key: (i: Obj) => string; value: (i: Obj) => number; with: (i: Obj, v: number) => Obj; make?: (key: string, v: number, next: Fresh) => Obj; single?: boolean }
const one = (rec: string, table: Table, make: (v: number) => Obj, value: (i: Obj) => number, edit: (v: number) => Obj): Kind =>
  ({ rec, list: rec, table, single: true, rowId: () => table, key: () => 'one', value, with: (_i, v) => edit(v), make: (_k, v) => make(v) });
const exs = (i: Obj) => i.exercises as Obj[];
const rx = (i: Obj, e: Obj) => `own:rx:${i.id}/${e.exerciseId}`;   // one record per exercise of a routine: its load, times ten
const load10 = (e: Obj) => Math.round((e.load as number) * 10);
export const KINDS: Kind[] = [
  { rec: 'labs', list: 'labs', table: 'labs', rowId: (k) => k, key: (i) => i.id as string, value: (i) => i.value as number, with: (i, v) => ({ ...i, value: v }),
    make: (k, v) => ({ id: k, test: 't', value: v, unit: 'u', date: '2030-02-01', note: '' }) },
  { rec: 'health', list: 'health', table: 'health_entries', rowId: (k) => k, key: (i) => i.id as string, value: (i) => num(i.title)!, with: (i, v) => ({ ...i, title: `p ${v}` }),
    make: (k, v) => ({ id: k, kind: 'protocol', title: `p ${v}`, status: 'active', start: '2030-01-01', notes: '' }) },
  { rec: 'routines', list: 'routines', table: 'routines', rowId: (k) => k, key: (i) => i.id as string, value: (i) => num(i.name)!, with: (i, v) => ({ ...i, name: `r ${v}` }),
    make: (k, v, next) => ({ id: k, name: `r ${v}`, exercises: [v, next(), next()].map((l, j) => ({ exerciseId: `${k}e${j}`, sets: 3, reps: 8, restSec: 60, load: l / 10 })) }) },
  { rec: 'aliases', list: 'aliases', table: 'exercise_names', rowId: (k) => `alias:${k}`, key: (i) => i.name as string, value: (i) => num(i.id)!, with: (i, v) => ({ ...i, id: `ex${v}` }), make: (k, v) => ({ name: k, id: `ex${v}` }) },
  { rec: 'exercises', list: 'exercises', table: 'exercise_names', rowId: (k) => `custom:${k}`, key: (i) => i.id as string, value: (i) => num(i.name)!, with: (i, v) => ({ ...i, name: `c ${v}` }),
    make: (k, v) => ({ id: k, name: `c ${v}`, primary: [], secondary: [], equipment: 'other', kind: 'weight' }) },
  { rec: 'favourites', list: 'favourites', table: 'favourites', rowId: (k) => k, key: (i) => i.id as string, value: () => 1, with: (i) => i, make: (k) => ({ id: k }) },
  one('context', 'context', (v) => ({ latitude: v / 100 }), (i) => Math.round((i.latitude as number) * 100), (v) => ({ latitude: v / 100 })),
  one('profile', 'profile', (v) => ({ n: v }), (i) => i.n as number, (v) => ({ n: v })),
  one('plan', 'plan', (v) => ({ n: v }), (i) => i.n as number, (v) => ({ n: v })),
  one('foodPrefs', 'food_prefs', (v) => ({ n: v }), (i) => i.n as number, (v) => ({ n: v })),
];
export const OWNED_LISTS = KINDS.map((k) => k.list);
const record = (k: Kind, key: string) => `own:${k.rec}:${key}`;
const items = (s: Store, k: Kind) => s.loadList(k.list, listOk) as Obj[];
const kind = (rec: string) => KINDS.find((k) => k.rec === rec)!;

/** Every owned number a store shows, by record (a routine's exercises have a record each). */
export function ownedValues(s: Store): Map<string, number> {
  const out = new Map<string, number>();
  for (const k of KINDS) for (const i of items(s, k)) { out.set(record(k, k.key(i)), k.value(i)); if (k.rec === 'routines') for (const e of exs(i)) out.set(rx(i, e), load10(e)); }
  return out;
}
/** What is shown must be one of the latest writes of each record, and a deleted record must be gone. */
export function judgeOwned(view: Store, o: Oracle): string[] {
  const shown = ownedValues(view), bad: string[] = [];
  for (const [rec] of o.versions) {
    if (!rec.startsWith('own:')) continue;
    const actual = shown.get(rec) ?? null, ok = o.leaves(rec);
    if (!(ok.includes(actual as number) || (actual === null && ok.includes(WIPED)))) bad.push(`${rec} is ${actual}; the latest writes were ${ok.join(' or ')}`);
  }
  return bad;
}

/** The one way a phone writes an owned record, and the oracle entry for it (shared by the random operations and the finale). */
function kit({ rand, o, nextId }: Pick<OpCtx, 'rand' | 'o' | 'nextId'>) {
  const value: Fresh = () => o.fresh(() => 1 + rand.int(9000));
  /** What this phone saw before it wrote: the value it shows, a cleared record if it holds the tombstone, nothing if it never had the row. */
  const seen = (dev: Device, k: Kind, key: string, shown: number | undefined) => shown ?? (dev.store.getRow(k.table, OWNED_DATE, k.rowId(key))?.deleted ? WIPED : undefined);
  /** A new routine's exercises each start a record. */
  const newRx = (k: Kind, item: Obj) => { if (k.rec === 'routines') for (const e of exs(item)) o.write(rx(item, e), undefined, load10(e)); };
  /** A record a phone creates without having seen it before. */
  const born = (k: Kind, item: Obj) => { o.write(record(k, k.key(item)), undefined, k.value(item)); newRx(k, item); };
  const put = (dev: Device, k: Kind, item: Obj, v: number) => {
    const key = k.key(item), list = items(dev.store, k), was = list.find((i) => k.key(i) === key);
    dev.store.saveList(k.list, k.single ? [item] : was ? list.map((i) => (k.key(i) === key ? item : i)) : [...list, item], listOk);
    o.write(record(k, key), seen(dev, k, key, was && k.value(was)), v);
    if (!was) newRx(k, item);
  };
  const del = (dev: Device, k: Kind, item: Obj) => {
    const key = k.key(item);
    dev.store.saveList(k.list, items(dev.store, k).filter((i) => k.key(i) !== key), listOk);
    o.write(record(k, key), k.value(item), WIPED);
    if (k.rec === 'routines') for (const e of exs(item)) o.write(rx(item, e), load10(e), WIPED);   // a routine takes its exercises with it
  };
  const make = (k: Kind, v: number) => k.make!(k.single ? 'one' : `${k.rec}${nextId()}`, v, value);
  /** Change the load of one exercise of a routine: its record only. */
  const editEx = (dev: Device, item: Obj, at: number, v = value()) => {
    const e = exs(item)[at]!;
    dev.store.saveList('routines', items(dev.store, kind('routines')).map((r) => (r.id === item.id ? { ...r, exercises: exs(r).map((x) => (x.exerciseId === e.exerciseId ? { ...x, load: v / 10 } : x)) } : r)), listOk);
    o.write(rx(item, e), load10(e), v);
  };
  return { value, put, del, editEx, make, born, add: (dev: Device, k: Kind, v = k.rec === 'favourites' ? 1 : value()) => put(dev, k, make(k, v), v), edit: (dev: Device, k: Kind, item: Obj, v = value()) => put(dev, k, k.with(item, v), v) };
}

export function ownedOps(ctx: OpCtx): Record<string, Op> {
  const { rand, o } = ctx, { add, edit, del, editEx, make, value, born } = kit(ctx);
  const many = KINDS.filter((k) => !k.single), editable = KINDS.filter((k) => k.rec !== 'favourites');
  /** The rows of one item (a routine has two tables), as the phone stores them. */
  const rowsOfItem = (d: Device, k: Kind, item: Obj) => [[k.table, k.rowId(k.key(item))], ...(k.rec === 'routines' ? [['routine_exercises', '']] : [])].flatMap(([t, id]) =>
    (JSON.parse(d.backend.getItem(`macro.v2.${t}.${OWNED_DATE}`) ?? '[]') as Obj[]).filter((r) => (id ? r.id === id : r.routine === item.id)).map((r) => [t as Table, r] as const));
  /** What a sync does for one item: each phone takes in the other's rows of it. */
  const swap = (a: Device, b: Device, k: Kind, item: Obj) => { const ra = rowsOfItem(a, k, item), rb = rowsOfItem(b, k, item); for (const [t, r] of rb) a.store.absorbRows(t, [r as never]); for (const [t, r] of ra) b.store.absorbRows(t, [r as never]); };
  /** At least `n` items both phones hold: any missing ones are made on `a` and taken in by `b`, as if they had synced. */
  const shared = (a: Device, b: Device, k: Kind, n: number) => {
    const ok = (i: Obj) => k.rec !== 'routines' || exs(i).length >= 3;
    while (both(a, b, k).filter(ok).length < n) {
      const item = make(k, value());
      a.store.saveList(k.list, [...items(a.store, k), item], listOk); born(k, item);
      for (const [t, r] of rowsOfItem(a, k, item)) b.store.absorbRows(t, [r as never]);
    }
    return both(a, b, k).filter(ok);
  };
  const both = (a: Device, b: Device, k: Kind) => { const mine = new Set(items(b.store, k).map((i) => k.key(i))); return items(a.store, k).filter((i) => mine.has(k.key(i))); };
  return {
    ownedAdd: (dev) => add(dev, rand.pick(KINDS)!),
    ownedEdit: (dev) => {
      const k = rand.pick(editable)!, item = rand.pick(items(dev.store, k));
      if (!item) { if (k.single) add(dev, k); } else if (k.rec === 'routines' && rand.chance(0.5)) editEx(dev, item, rand.int(exs(item).length)); else edit(dev, k, item);
    },
    ownedDelete: (dev) => { const k = rand.pick(KINDS)!, item = rand.pick(items(dev.store, k)); if (item) del(dev, k, item); },
    /** Two phones holding the same item, neither syncing: one deletes it, the other edits it twice. The delete outranks the edits, as with a meal. */
    ownedDuel: (dev) => {
      const q = rand.pick(ctx.devices.filter((d) => d !== dev)), k = rand.pick(many); if (!q || !k) return;
      const item = rand.pick(both(dev, q, k)); if (!item) return;
      del(dev, k, item);
      const again = () => items(q.store, k).find((i) => k.key(i) === k.key(item))!;
      if (k.rec !== 'favourites') { edit(q, k, again()); edit(q, k, again()); }
    },
    /** A phone holds a list; meanwhile another deletes one item and adds one, and the phone pulls them; then it saves its OLD copy, twice, each time with a change of its own.
     *  What was deleted must stay deleted, what was added must stay, and its own changes must land. (It never reloads: the copy is the stale one.) */
    ownedStale: (dev) => {
      const q = rand.pick(ctx.devices.filter((d) => d !== dev)), k = rand.pick(many); if (!q || !k) return;
      const common = shared(dev, q, k, 2), held = items(dev.store, k), x = common[0]!, y = k.rec === 'favourites' ? undefined : common[1]!;
      del(q, k, x);
      const v = value(), z = make(k, v); q.store.saveList(k.list, [...items(q.store, k), z], listOk);
      born(k, z);
      for (const it of [x, z]) for (const [t, r] of rowsOfItem(q, k, it)) dev.store.absorbRows(t, [r as never]);   // the pull
      let lastY = y ? k.value(y) : 0;
      const save = (extra: Obj[]) => {
        const v1 = value();
        dev.store.saveList(k.list, [...held.map((i) => (y && k.key(i) === k.key(y) ? k.with(i, v1) : i)), ...extra], listOk);
        if (y) { o.write(record(k, k.key(y)), lastY, v1); lastY = v1; }
      };
      const w = make(k, k.rec === 'favourites' ? 1 : value()), u = make(k, k.rec === 'favourites' ? 1 : value());
      save([w]); born(k, w);
      save([w, u]); born(k, u);
      const now = items(localStore(dev.backend), k), has = (i: Obj) => now.some((n) => k.key(n) === k.key(i));
      if (has(x)) o.violations.push(`${dev.name}: ${k.rec} ${k.key(x)} deleted elsewhere came back from a stale copy`);
      if (!has(z)) o.violations.push(`${dev.name}: ${k.rec} ${k.key(z)} added elsewhere was deleted by a stale copy`);
      if (!has(w) || !has(u)) o.violations.push(`${dev.name}: ${k.rec} a stale copy lost its own additions`);
    },
    /** The app starts and saves a list without having loaded it: it may add and change, it must delete nothing. */
    ownedFresh: (dev) => {
      const k = rand.pick(many)!;
      if (!items(dev.store, k).length) add(dev, k);
      const before = items(localStore(dev.backend), k).map(k.key), v = value(), item = make(k, v);
      localStore(dev.backend).saveList(k.list, [item], listOk);
      born(k, item);
      const now = items(localStore(dev.backend), k).map(k.key);
      if (before.some((b) => !now.includes(b))) o.violations.push(`${dev.name}: a save of ${k.rec} from a copy that never loaded it deleted ${before.filter((b) => !now.includes(b)).join()}`);
    },
    /** Two phones holding the same routine: one removes its first exercise, the other changes the load of its last; the rows are exchanged. Both changes must survive. */
    ownedRoutineDuel: (dev) => {
      const q = rand.pick(ctx.devices.filter((d) => d !== dev)), k = kind('routines'); if (!q) return;
      const r = make(k, value()), first = exs(r)[0]!, last = exs(r)[exs(r).length - 1]!, v = value();   // a routine both phones have just synced
      dev.store.saveList('routines', [...items(dev.store, k), r], listOk); born(k, r);
      for (const [t, row] of rowsOfItem(dev, k, r)) q.store.absorbRows(t, [row as never]);
      dev.store.saveList('routines', items(dev.store, k).map((x) => (x.id === r.id ? { ...x, exercises: exs(x).slice(1) } : x)), listOk);
      o.write(rx(r, first), load10(first), WIPED);
      editEx(q, items(q.store, k).find((x) => x.id === r.id)!, exs(r).length - 1, v);
      swap(dev, q, k, r);
      for (const d of [dev, q]) {
        const got = exs(items(d.store, k).find((x) => x.id === r.id) ?? { exercises: [] });
        if (got.some((e) => e.exerciseId === first.exerciseId) || got.find((e) => e.exerciseId === last.exerciseId)?.load !== v / 10) o.violations.push(`${d.name}: routine ${r.id}: removing one exercise on one phone and changing another on a second lost one of the two`);
      }
    },
  };
}

/** Finale, on converged phones, each step followed by a convergence the caller runs: every kind gets a record, every record is edited on some phone, then every other record is deleted. All must win everywhere. */
export function finaleOwned(rand: Rng, o: Oracle, devices: Device[], nextId: () => number) {
  const { add, edit, del, editEx } = kit({ rand, o, nextId }), dev = () => rand.pick(devices)!;
  const find = (d: Device, k: Kind, i: Obj) => items(d.store, k).find((x) => k.key(x) === k.key(i))!;
  return {
    write: () => { for (const k of KINDS) add(dev(), k); },
    edit: () => {
      for (const k of KINDS.filter((x) => x.rec !== 'favourites')) for (const i of items(devices[0]!.store, k)) {
        const d = dev(); edit(d, k, find(d, k, i));
        if (k.rec === 'routines') exs(i).forEach((_, at) => { const d2 = dev(); editEx(d2, find(d2, k, i), at); });
      }
    },
    remove: () => { for (const k of KINDS) items(devices[0]!.store, k).forEach((i, n) => { if (n % 2 === 0) del(dev(), k, i); }); },
  };
}
