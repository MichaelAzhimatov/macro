// 0.2 storage-sync — the Store interface, the key-value Backend it sits on, and a test backend
import type { Day, Targets } from '../0.1-data-model';
import type { FoodsRecord } from './merge';
import type { Row, Table } from './rows';

export type { FoodsRecord };

export interface Backend {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  /** Every key stored. localStorage has no such method; the store reads its `length` and `key(i)` instead. */
  keys?(): string[];
}

export interface Store {
  loadDays(): Day[];
  saveDay(day: Day): void;
  /** Clears single fields of a day on purpose: 'weight', 'sleep', 'session', 'notes' or 'body:<site>'. A day saved with a field missing never clears it. */
  clearFields(date: string, fields: string[]): void;
  /** Marks every row of the day deleted (the day stays, as its tombstones). */
  deleteDay(date: string): void;
  loadFoods(): FoodsRecord;
  /** Never deletes: a food missing from `data` stays. Delete with `deleteFood`. */
  saveFoods(data: FoodsRecord): void;
  /** Records a tombstone, so the delete survives sync and a stale copy cannot bring the food back. */
  deleteFood(key: string): void;
  loadTargets(): Targets | null;
  saveTargets(t: Targets): void;
  /** Generic list under `macro.v1.<name>`; the caller supplies the validator for untrusted data. */
  loadList<T>(name: string, validate: (raw: unknown) => { items: T[]; errors: string[] }): T[];
  /** Ids of the items of an owned list (health, labs, routines, aliases ...) that have a stored tombstone. Saving a list may still put one back on purpose; a backup restore must not. */
  deletedIds(name: string): string[];
  /** Same validator as loadList: it decides whether the stored blob is clean before it is overwritten. */
  saveList<T>(name: string, items: T[], validate: (raw: unknown) => { items: T[]; errors: string[] }): void;
  /** Copy the blob stored under `name` (days, foods, targets or a list name) aside, so a save that drops entries loses nothing. */
  preserve(name: string): void;
  // --- sync (see 0.5) ---
  /** Merge a day (as a whole Day) into the rows. Never bumps a rev and never marks anything dirty. */
  absorbDay(day: Day): void;
  /** Rows that came from the server: merged by the one rule, no rev bumped, nothing marked. */
  absorbRows(table: Table, rows: Row[]): void;
  /** One stored row (deleted ones too), for pushing. */
  getRow(table: Table, date: string, id: string): Row | undefined;
  /** How far the server's row table has been read (its `seq`); 0 before the first pull. */
  cursor(table: Table): number;
  setCursor(table: Table, seq: number): void;
  absorbFoods(data: FoodsRecord): void;
  absorbTargets(t: Targets): void;
  /** What changed on this device since it was last synced: key -> position in the change order. Row keys read `<table>:<id>@<date>`. */
  dirty(): Record<string, number>;
  mark(key: string): void;
  /** Forget a dirty key, but only if it was not changed again since `stamp`. */
  clean(key: string, stamp: number): void;
  /** The server tag (updated_at) last seen for a record, for If-Match. */
  seen(key: string): string | undefined;
  setSeen(key: string, tag: string): void;
  /** First sync only: everything stored before the journal existed counts as unsynced. Safe to call every time. */
  initSync(): void;
  /** Which kinds of data ('days', 'foods', 'targets') had something unreadable that nobody has acknowledged yet. Sync does not push these. */
  damaged(): ('days' | 'foods' | 'targets')[];
  /** The owner has seen the damage (the kept copies stay). Quiet until different damage turns up. */
  acknowledgeProblems(): void;
  /** The raw text of every copy kept aside (`<name>.corrupt.<n>`) for the given blob names, e.g. for a full export. */
  kept(names: string[]): Record<string, string>;
  /** Keys of the older day layouts that were moved to rows and kept (the single blob, one key per day). Deleting them is the owner's decision, after an export. */
  oldCopies(): string[];
  /** The server refused this row: it is not retried, and shows in `problems()` with the reason until the row changes or `acknowledgeProblems()`. */
  reject(key: string, stamp: number, reason: string): void;
  /** Everything unreadable found by loads so far, newest load per kind. */
  problems(): string[];
}

export function memoryBackend(): Backend {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, v),
    removeItem: (k) => void m.delete(k),
    keys: () => [...m.keys()],
  };
}
