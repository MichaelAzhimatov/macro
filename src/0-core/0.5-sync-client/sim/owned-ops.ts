// 0.5 sync-client — test support: the user-owned lists (labs, health, routines, aliases ... DATA.md §9) added, edited and deleted on several phones
import { OWNED_DATE, type Store, type Table } from '../../0.2-storage-sync';
import type { Device } from './net';
import { listOk } from './net';
import type { Op, OpCtx } from './ops';
import type { Rng } from './prng';
import { WIPED, type Oracle } from './oracle';

type Obj = Record<string, unknown>;
const num = (t: unknown) => { const m = /(\d+(?:\.\d+)?)$/.exec(String(t ?? '')); return m ? Number(m[1]) : null; };

/** One thing the oracle follows: a list name, the row that holds it, and how to make, read and change its one number. Values are never reused for a key. */
interface Kind { rec: string; list: string; table: Table; rowId: (key: string) => string; key: (i: Obj) => string; value: (i: Obj) => number; with: (i: Obj, v: number) => Obj; make?: (key: string, v: number) => Obj; single?: boolean; editOnly?: boolean }
const one = (rec: string, list: string, table: Table, rowId: string, make: (v: number) => Obj, value: (i: Obj) => number, edit: (i: Obj, v: number) => Obj): Kind =>
  ({ rec, list, table, single: true, rowId: () => rowId, key: () => 'one', value, with: edit, make: (_k, v) => make(v) });
const first = (i: Obj) => (i.exercises as Obj[])[0]!;
export const KINDS: Kind[] = [
  { rec: 'labs', list: 'labs', table: 'labs', rowId: (k) => k, key: (i) => i.id as string, value: (i) => i.value as number, with: (i, v) => ({ ...i, value: v }),
    make: (k, v) => ({ id: k, test: 't', value: v, unit: 'u', date: '2030-02-01', note: '' }) },
  { rec: 'health', list: 'health', table: 'health_entries', rowId: (k) => k, key: (i) => i.id as string, value: (i) => num(i.title)!, with: (i, v) => ({ ...i, title: `p ${v}` }),
    make: (k, v) => ({ id: k, kind: 'protocol', title: `p ${v}`, status: 'active', start: '2030-01-01', notes: '' }) },
  { rec: 'routines', list: 'routines', table: 'routines', rowId: (k) => k, key: (i) => i.id as string, value: (i) => num(i.name)!, with: (i, v) => ({ ...i, name: `r ${v}` }),
    make: (k, v) => ({ id: k, name: `r ${v}`, exercises: [{ exerciseId: 'x', sets: 3, reps: 8, restSec: 60, load: v / 10 }] }) },
  { rec: 'rex', list: 'routines', table: 'routine_exercises', editOnly: true, rowId: (k) => `${k}#1`, key: (i) => i.id as string, value: (i) => Math.round((first(i).load as number) * 10),
    with: (i, v) => ({ ...i, exercises: [{ ...first(i), load: v / 10 }, ...(i.exercises as Obj[]).slice(1)] }) },
  { rec: 'aliases', list: 'aliases', table: 'exercise_names', rowId: (k) => `alias:${k}`, key: (i) => i.name as string, value: (i) => num(i.id)!, with: (i, v) => ({ ...i, id: `ex${v}` }), make: (k, v) => ({ name: k, id: `ex${v}` }) },
  { rec: 'exercises', list: 'exercises', table: 'exercise_names', rowId: (k) => `custom:${k}`, key: (i) => i.id as string, value: (i) => num(i.name)!, with: (i, v) => ({ ...i, name: `c ${v}` }),
    make: (k, v) => ({ id: k, name: `c ${v}`, primary: [], secondary: [], equipment: 'other', kind: 'weight' }) },
  { rec: 'favourites', list: 'favourites', table: 'favourites', rowId: (k) => k, key: (i) => i.id as string, value: () => 1, with: (i) => i, make: (k) => ({ id: k }), editOnly: false },
  one('context', 'context', 'context', 'context', (v) => ({ latitude: v / 100 }), (i) => Math.round((i.latitude as number) * 100), (_i, v) => ({ latitude: v / 100 })),
  one('profile', 'profile', 'profile', 'profile', (v) => ({ n: v }), (i) => i.n as number, (_i, v) => ({ n: v })),
  one('plan', 'plan', 'plan', 'plan', (v) => ({ n: v }), (i) => i.n as number, (_i, v) => ({ n: v })),
  one('foodPrefs', 'foodPrefs', 'food_prefs', 'food_prefs', (v) => ({ n: v }), (i) => i.n as number, (_i, v) => ({ n: v })),
];
export const OWNED_LISTS = [...new Set(KINDS.map((k) => k.list))];
const record = (k: Kind, key: string) => `own:${k.rec}:${key}`;
const items = (s: Store, k: Kind) => s.loadList(k.list, listOk) as Obj[];

/** Every owned number a store shows, by record. */
export function ownedValues(s: Store): Map<string, number> {
  const out = new Map<string, number>();
  for (const k of KINDS) for (const i of items(s, k)) out.set(record(k, k.key(i)), k.value(i));
  return out;
}
/** The owned records no one agrees about: what is shown must be one of the latest writes, and a deleted record must be gone. */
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
  const value = () => o.fresh(() => 1 + rand.int(9000));
  /** What this phone saw before it wrote: the value it shows, a cleared record if it holds the tombstone, nothing if it never had the row. */
  const seen = (dev: Device, k: Kind, key: string, shown: number | undefined) => shown ?? (dev.store.getRow(k.table, OWNED_DATE, k.rowId(key))?.deleted ? WIPED : undefined);
  const put = (dev: Device, k: Kind, item: Obj, v: number) => {
    const key = k.key(item), list = items(dev.store, k), was = list.find((i) => k.key(i) === key);
    dev.store.saveList(k.list, k.single ? [item] : was ? list.map((i) => (k.key(i) === key ? item : i)) : [...list, item], listOk);
    o.write(record(k, key), seen(dev, k, key, was && k.value(was)), v);
  };
  return {
    value, put,
    add: (dev: Device, k: Kind, v = k.rec === 'favourites' ? 1 : value()) => put(dev, k, k.make!(k.single ? 'one' : `${k.rec}${nextId()}`, v), v),
    edit: (dev: Device, k: Kind, item: Obj, v = value()) => put(dev, k, k.with(item, v), v),
    del(dev: Device, k: Kind, item: Obj) {
      const key = k.key(item);
      dev.store.saveList(k.list, items(dev.store, k).filter((i) => k.key(i) !== key), listOk);
      for (const x of KINDS.filter((y) => y.list === k.list && (y.rec === k.rec || (y.rec === 'rex' && k.rec === 'routines')))) o.write(record(x, key), x.value(item), WIPED);   // a routine takes its exercises with it
    },
  };
}

export function ownedOps(ctx: OpCtx): Record<string, Op> {
  const { rand } = ctx, { add, edit, del } = kit(ctx);
  const many = KINDS.filter((k) => !k.single && !k.editOnly), editable = KINDS.filter((k) => k.rec !== 'favourites');
  return {
    ownedAdd: (dev) => add(dev, rand.pick(KINDS.filter((k) => k.make))!),
    ownedEdit: (dev) => { const k = rand.pick(editable)!, item = rand.pick(items(dev.store, k)); if (item) edit(dev, k, item); else if (k.single) add(dev, k); },
    ownedDelete: (dev) => { const k = rand.pick(KINDS.filter((x) => x.rec !== 'rex'))!, item = rand.pick(items(dev.store, k)); if (item) del(dev, k, item); },
    /** Two phones holding the same item, neither syncing: one deletes it, the other edits it twice. The delete outranks the edits, as with a meal. */
    ownedDuel: (dev) => {
      const q = rand.pick(ctx.devices.filter((d) => d !== dev)), k = rand.pick(many); if (!q || !k) return;
      const mine = new Set(items(q.store, k).map((i) => k.key(i))), item = rand.pick(items(dev.store, k).filter((i) => mine.has(k.key(i))));
      if (!item) return;
      del(dev, k, item);
      const again = () => items(q.store, k).find((i) => k.key(i) === k.key(item))!;
      if (k.rec !== 'favourites') { edit(q, k, again()); edit(q, k, again()); }
    },
  };
}

/** Finale, on converged phones, each step followed by a convergence the caller runs: every kind gets a record, every record is edited on some phone, then every other record is deleted. All must win everywhere. */
export function finaleOwned(rand: Rng, o: Oracle, devices: Device[], nextId: () => number) {
  const { add, edit, del } = kit({ rand, o, nextId }), dev = () => rand.pick(devices)!;
  return {
    write: () => { for (const k of KINDS.filter((x) => x.make)) add(dev(), k); },
    edit: () => { for (const k of KINDS.filter((x) => x.rec !== 'favourites')) for (const i of items(devices[0]!.store, k)) { const d = dev(); edit(d, k, items(d.store, k).find((x) => k.key(x) === k.key(i))!); } },
    remove: () => { for (const k of KINDS.filter((x) => x.rec !== 'rex')) items(devices[0]!.store, k).forEach((i, n) => { if (n % 2 === 0) del(dev(), k, i); }); },
  };
}
