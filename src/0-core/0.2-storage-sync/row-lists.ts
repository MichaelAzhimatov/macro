// 0.2 storage-sync — phone-owned lists as rows: each saveList name keeps its API, but items live as rows of an owned table (DATA.md §9)
import { OWNED_DATE, OWNED_TABLES, stampRow, tombstone, type OwnedTable, type Row } from './rows';
import { canon } from './merge';
import { listReader } from './readers';
import { listKeys, type Io } from './io';
import type { Backend } from './store';

type Obj = Record<string, unknown>;
type Validate<T> = (raw: unknown) => { items: T[]; errors: string[] };
type Want = [OwnedTable, Row][];
interface Adapter {
  tables: readonly OwnedTable[];
  /** The rows (rev 0, no stamping yet) an item list stands for. */
  toRows(items: Obj[]): Want;
  /** The items the live rows stand for. `get` gives the live rows of a table that this list owns. */
  fromRows(get: (t: OwnedTable) => Row[]): Obj[];
  /** Of the stored rows, those this list owns (two lists share exercise_names). */
  owns?(r: Row): boolean;
}

const row = (id: string, fields: Obj): Row => ({ id: id.slice(0, 100), date: OWNED_DATE, rev: 0, ...fields });
const plain = ({ id: _i, date: _d, rev: _r, deleted: _x, ...rest }: Row): Obj => rest;
const byId = (a: Row, b: Row) => (a.id < b.id ? -1 : 1);
/** The order the list was saved in (`pos`), then by id; rows without a place sort first. */
const byPos = (a: Row, b: Row) => ((a.pos as number) ?? 0) - ((b.pos as number) ?? 0) || byId(a, b);

/** A list of items with an `id`: one row each, the item's fields as the row's (`rename`: item field -> row field, for names a row reserves). */
const many = (table: OwnedTable, rename: Record<string, string> = {}, ordered = false): Adapter => {
  const back = Object.fromEntries(Object.entries(rename).map(([a, b]) => [b, a]));
  const map = (o: Obj, m: Record<string, string>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [m[k] ?? k, v]));
  return {
    tables: [table],
    toRows: (items) => items.filter((i) => typeof i.id === 'string' && i.id).map((i, n) => [table, row(i.id as string, { ...map(Object.fromEntries(Object.entries(i).filter(([k]) => k !== 'id')), rename), ...(ordered ? { pos: n + 1 } : {}) })]),
    fromRows: (get) => get(table).sort(byPos).map(({ pos: _p, ...r }) => ({ id: r.id, ...map(plain(r as Row), back) })),
  };
};
/** A list that holds at most one item: one row, the item whole in `v`. */
const single = (table: OwnedTable): Adapter => ({
  tables: [table],
  toRows: (items) => (items[0] ? [[table, row(table, { v: items[0] })]] : []),
  fromRows: (get) => get(table).map((r) => r.v as Obj),
});
const exercise = (kind: 'alias' | 'custom', toRow: (i: Obj) => Row, fromRow: (r: Row) => Obj): Adapter => ({
  tables: ['exercise_names'], owns: (r) => r.kind === kind,
  toRows: (items) => items.map((i, n) => ['exercise_names', { ...toRow(i), pos: n + 1 }]),
  fromRows: (get) => get('exercise_names').sort(byPos).map(fromRow),
});

/** A routine is a row, and each of its exercises a row of its own, so two phones editing different exercises of one routine both keep their edit. */
const routines: Adapter = {
  tables: ['routines', 'routine_exercises'],
  toRows: (items) => items.flatMap((r, i) => [['routines', row(r.id as string, { name: r.name, pos: i + 1 })] as [OwnedTable, Row],
    ...(r.exercises as Obj[]).map((e, i): [OwnedTable, Row] => ['routine_exercises', row(`${r.id}#${i + 1}`, { routine: r.id, n: i + 1, ...e })])]),
  fromRows: (get) => {
    const ex = get('routine_exercises');
    return get('routines').sort(byPos).flatMap((r) => {
      const mine = ex.filter((e) => e.routine === r.id).sort((a, b) => (a.n as number) - (b.n as number) || byId(a, b));
      return mine.length ? [{ id: r.id, name: r.name, exercises: mine.map(({ routine: _r, n: _n, ...e }) => plain({ ...e } as Row)) }] : [];   // a routine with no exercise left is gone
    });
  },
};

export const ADAPTERS: Record<string, Adapter> = {
  health: many('health_entries'), labs: many('labs', { date: 'on' }), favourites: many('favourites', {}, true), routines,
  context: single('context'), profile: single('profile'), plan: single('plan'), foodPrefs: single('food_prefs'),
  aliases: exercise('alias', (i) => row(`alias:${String(i.name).slice(0, 90)}`, { kind: 'alias', name: i.name, exerciseId: i.id }), (r) => ({ name: r.name, id: r.exerciseId })),
  exercises: exercise('custom', (i) => row(`custom:${i.id}`, { kind: 'custom', v: i }), (r) => r.v as Obj),
};
/** For code that has no store (the server's coach tools): the items a list's rows stand for, and the rows (rev 0) an item list stands for. */
export const itemsOfRows = (name: string, rows: Partial<Record<OwnedTable, Row[]>>): Obj[] => { const a = ADAPTERS[name]!; return a.fromRows((t) => (rows[t] ?? []).filter((r) => !r.deleted && (!a.owns || a.owns(r)))); };
export const rowsOfItems = (name: string, items: Obj[]): Want => ADAPTERS[name]!.toRows(items);
export const isAdapted = (name: string) => Object.hasOwn(ADAPTERS, name);

/** The rows an edit changes: new or changed ones with their rev stamped, and a tombstone for each stored live row that is no longer wanted.
 *  `saw(row)`, when given, says whether the caller held that row live when it loaded the list (a copy that never held a row neither deletes it nor brings it back; without it nothing is protected);
 *  a row the order of the list put in a new place keeps the place it had while the order allows (`pos`), so deleting one does not touch the others. */
export function diffOwned(want: Row[], stored: Row[], saw?: (r: Row) => boolean): Row[] {
  const have = new Map(stored.map((r) => [r.id, r])), ids = new Set<string>();
  const out: Row[] = [];
  let prev = 0;
  for (const w of new Map(want.map((r) => [r.id, r])).values()) {
    const s = have.get(w.id);
    if (s?.deleted && saw?.(s)) continue;   // deleted since this copy was loaded: a stale copy cannot bring it back
    ids.add(w.id);
    if (typeof w.pos === 'number') { const old = s?.pos; w.pos = typeof old === 'number' && old > prev ? old : prev + 1; prev = w.pos as number; }
    const next = stampRow(w, s);
    if (!s || canon(next) !== canon(s)) out.push(next);
  }
  for (const s of stored) if (!s.deleted && !ids.has(s.id) && (!saw || saw(s))) out.push(tombstone(s, true));
  return out;
}

interface RowIo { load(t: OwnedTable, date: string): Row[]; put(t: OwnedTable, rows: Row[]): void }
const BLOB = (name: string) => `macro.v1.${name}`, MOVED = (name: string) => `macro.v2.moved.${name}`;

export function ownedLists(backend: Backend, io: Io, rs: RowIo, mark: (keys: string[]) => void) {
  const stored = (a: Adapter, t: OwnedTable) => rs.load(t, OWNED_DATE).filter((r) => !a.owns || a.owns(r));
  /** Per list, the live rows the last load or save of this copy held: a save may only delete, or refuse to resurrect, rows it knew. */
  const known = new Map<string, Set<string>>();
  const snapshot = (name: string) => { const a = ADAPTERS[name]!; known.set(name, new Set(a.tables.flatMap((t) => stored(a, t).filter((r) => !r.deleted).map((r) => `${t}:${r.id}`)))); };
  const write = (rows: Want) => {
    mark(rows.map(([t, r]) => `${t}:${r.id}@${r.date}`));   // marked first: a mark with no value behind it is harmless, an unmarked value would never sync
    for (const t of OWNED_TABLES) { const mine = rows.filter(([x]) => x === t).map(([, r]) => r); if (mine.length) rs.put(t, mine); }
  };
  /** Once per list: the old blob's items become rows (never over a row already there, so a server copy wins). The blob stays as an old copy. */
  function moveBlob(name: string, validate: Validate<unknown>): boolean {
    if (backend.getItem(MOVED(name)) !== null) return true;
    const raw = backend.getItem(BLOB(name));
    if (raw === null) return true;   // nothing to move (looked at again next time: an older tab may still write one)
    const a = ADAPTERS[name]!;
    try {
      const read = listReader(validate)(raw);
      if (read.errors.length) { io.aside(BLOB(name)); io.problems.set(BLOB(name), read.errors.map((e) => `${BLOB(name)}: ${e}`)); }   // damaged: a copy is kept, and the owner is told
      const have = new Set(a.tables.flatMap((t) => rs.load(t, OWNED_DATE).map((r) => `${t}:${r.id}`)));
      write(a.toRows(read.value as Obj[]).filter(([t, r]) => !have.has(`${t}:${r.id}`)));
      backend.setItem(MOVED(name), '1');
      return true;
    } catch { io.problems.set(`moving ${name}`, [`${name}: could not move to the new storage yet (storage full?); the old copy is still shown`]); return false; }
  }
  return {
    load<T>(name: string, validate: Validate<T>): T[] {
      if (!moveBlob(name, validate)) return listReader(validate)(backend.getItem(BLOB(name)) ?? '[]').value;
      snapshot(name);
      const a = ADAPTERS[name]!, r = validate(a.fromRows((t) => stored(a, t).filter((x) => !x.deleted)));
      io.problems.set(`list:${name}`, r.errors.map((e) => `${BLOB(name)}: ${e}`));   // worded like the old blob's problems, which callers look for
      return r.items;
    },
    save<T>(name: string, items: T[], validate: Validate<T>) {
      moveBlob(name, validate);
      const a = ADAPTERS[name]!, next = a.toRows(items as Obj[]);
      const was = known.get(name), saw = (t: OwnedTable) => was && ((r: Row) => was.has(`${t}:${r.id}`));   // a copy that never loaded this list knows nothing to protect
      write(a.tables.flatMap((t) => diffOwned(next.filter(([x]) => x === t).map(([, r]) => r), stored(a, t), saw(t)).map((r): [OwnedTable, Row] => [t, r])));
      snapshot(name);
    },
    /** Blobs of the lists that moved: kept, never deleted by us. */
    oldCopies: () => listKeys(backend).filter((k) => /^macro\.v2\.moved\./.test(k)).map((k) => BLOB(k.slice('macro.v2.moved.'.length))).filter((k) => backend.getItem(k) !== null),
  };
}
