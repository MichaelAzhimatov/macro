// 0.2 storage-sync — the Store interface, the key-value Backend it sits on, and a test backend
import type { Day, Food, Composite, Targets } from '../0.1-data-model';

export interface Backend {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface Store {
  loadDays(): Day[];
  saveDay(day: Day): void;
  deleteDay(date: string): void;
  loadFoods(): { foods: Food[]; composites: Composite[] };
  saveFoods(data: { foods: Food[]; composites: Composite[] }): void;
  loadTargets(): Targets | null;
  saveTargets(t: Targets): void;
  /** Generic list under `macro.v1.<name>`; the caller supplies the validator for untrusted data. */
  loadList<T>(name: string, validate: (raw: unknown) => { items: T[]; errors: string[] }): T[];
  /** Same validator as loadList: it decides whether the stored blob is clean before it is overwritten. */
  saveList<T>(name: string, items: T[], validate: (raw: unknown) => { items: T[]; errors: string[] }): void;
  /** Copy the blob stored under `name` (days, foods, targets or a list name) aside, so a save that drops entries loses nothing. */
  preserve(name: string): void;
  /** The raw text of every copy kept aside (`<name>.corrupt.<n>`) for the given blob names, e.g. for a full export. */
  kept(names: string[]): Record<string, string>;
  /** Everything unreadable found by loads so far, newest load per kind. */
  problems(): string[];
}

export function memoryBackend(): Backend {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, v),
    removeItem: (k) => void m.delete(k),
  };
}
